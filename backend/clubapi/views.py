import json
import re
import secrets
import uuid
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.core.exceptions import RequestDataTooBig, ValidationError
from django.core.validators import URLValidator
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.http import HttpResponse, JsonResponse
from django.urls import reverse
from django.middleware.csrf import get_token, rotate_token
from django.views.csrf import csrf_failure as default_csrf_failure
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from .models import (Activity, Application, Department, DepartmentPlan, Event, EventChecklist, Member, Participant, Workshop, WorkspaceVersion, PortalAccess, SiteSettings, LegacySettings, DepartmentCover)
from .department_covers import MAX_COVER_BYTES, cover_content_type
from .legacy import default_legacy_entries, validate_legacy_entries
from .portal import SCOPED_COLLECTIONS, portal_identity, scoped_rows
from .settings_form import SiteSettingsForm

ACTIVE_EVENTS = Q(data__removed__isnull=True) | Q(data__removed=False)

COLLECTIONS = {'departments': Department, 'events': Event, 'members': Member, 'workshops': Workshop,
               'applications': Application, 'participants': Participant, 'plans': DepartmentPlan, 'tasks': EventChecklist}

def bad(message, status=400):
    return JsonResponse({'error': message}, status=status)

def csrf_failure(request, reason=''):
    if request.path_info.startswith('/api/'):
        return JsonResponse({'error': 'CSRF verification failed.', 'code': 'csrf_failed'}, status=403)
    return default_csrf_failure(request, reason=reason)

def body(request):
    try:
        value = json.loads(request.body)
        if isinstance(value, dict):
            return value
    except (ValueError, RequestDataTooBig, RecursionError):
        pass
    return None

def snapshot(identity):
    role = identity.get('role')
    scope = identity.get('scope')
    rules = SCOPED_COLLECTIONS.get(role, {})
    data = {}
    for name, model in COLLECTIONS.items():
        rows = model.objects.order_by('key')
        if name == 'events':
            rows = rows.filter(ACTIVE_EVENTS)
            if role != 'leadership':
                visible = Q(data__status__isnull=True) | ~Q(data__status='Draft')
                if role == 'project-owner':
                    visible |= Q(key=scope)
                rows = rows.filter(visible)
        elif name != 'departments' and role != 'leadership':
            rows = scoped_rows(rows, rules[name], scope) if name in rules else rows.none()
        data[name] = (
            {row.key: row.data.get('items', []) for row in rows} if name in ('plans', 'tasks')
            else [row.data for row in rows]
        )
    data['activity'] = [
        {'message': row.message, 'timestamp': row.timestamp.isoformat()} for row in Activity.objects.all()[:40]
    ] if role == 'leadership' else []
    settings = SiteSettings.objects.filter(pk=1).first() or SiteSettings()
    data['site'] = {name: getattr(settings, name) for name in SiteSettingsForm.base_fields}
    if identity.get('superuser'):
        data['totalUsers'] = get_user_model().objects.count()
    return data


@require_GET
def health(request):
    return JsonResponse({'ok': True})

@never_cache
@ensure_csrf_cookie
@require_GET
def csrf(request):
    return JsonResponse({'csrfToken': get_token(request)})

@never_cache
@require_GET
def session(request):
    return JsonResponse(portal_identity(request.user))

@never_cache
@require_POST
def login_view(request):
    values = body(request)
    if not values or not all(isinstance(values.get(field), str) and values[field] for field in ('username', 'password')):
        return bad('Provide username and password.')
    user = authenticate(request, username=values.get('username', ''), password=values.get('password', ''))
    identity = portal_identity(user) if user else {'authenticated': False}
    if not identity['authenticated']:
        return bad('Invalid credentials or no portal access.', 403)
    login(request, user)
    return JsonResponse({**identity, 'csrfToken': get_token(request)})

@never_cache
@require_POST
def logout_view(request):
    logout(request)
    rotate_token(request)
    return JsonResponse({'authenticated': False})

@never_cache
@require_http_methods(['GET', 'PATCH'])
def workspace(request):
    identity = portal_identity(request.user)
    if request.method == 'GET':
        version = WorkspaceVersion.objects.filter(pk=1).first()
        return JsonResponse({'data': snapshot(identity), 'revision': version.revision if version else 1})
    if not identity['authenticated']:
        return bad('Sign in to edit the workspace.', 403)
    values = body(request)
    if not values or not isinstance(values.get('changes'), dict):
        return bad('Invalid changes.')
    changes = values['changes']
    removed = values.get('removed', {})
    merge = values.get('merge', False)
    if not isinstance(merge, bool) or not isinstance(removed, dict) or (removed and not merge):
        return bad('Invalid removal request.')
    names = set(changes) | set(removed)
    if not names or not names.issubset(COLLECTIONS):
        return bad('Invalid collection.')
    role = identity['role']
    scope = identity.get('scope')
    rules = SCOPED_COLLECTIONS.get(role, {})
    if role != 'leadership' and (not merge or not names.issubset(rules) or 'events' in removed):
        return bad('You cannot edit this collection.', 403)
    for name, keys in removed.items():
        if name in ('applications', 'participants') or not isinstance(keys, list) or len(keys) > 2000 or any(
            not isinstance(key, str) or not key.strip() or len(key) > 128 or '\x00' in key for key in keys
        ):
            return bad('Invalid removal request.')
    validated = {}
    for name, value in changes.items():
        if name in ('plans', 'tasks'):
            if not isinstance(value, dict) or any(
                not isinstance(items, list) or any(not isinstance(item, dict) for item in items)
                for items in value.values()
            ):
                return bad('Expected a task map.')
            rows = [{'id': key, 'items': items} for key, items in value.items()]
        else:
            if not isinstance(value, list):
                return bad('Expected a list.')
            rows = value
        if len(rows) > 2000:
            return bad('Too many records.')
        key_field = 'slug' if name == 'departments' else 'id'
        records = {}
        for row in rows:
            key = row.get(key_field) if isinstance(row, dict) else None
            if not isinstance(key, str) or not key.strip() or '\x00' in key:
                return bad('Invalid record key.')
            if len(key) > 128:
                return bad('Record key too long.')
            if key in records:
                return bad('Duplicate record key.')
            if name == 'events' and (row.get('removed') or not valid_url(row.get('website', ''))):
                return bad('Invalid event website or status.')
            if name == 'departments' and not (
                valid_url(row.get('cover', '')) or row.get('cover') == department_cover_path(key) and isinstance(row.get('cover'), str)
            ):
                return bad('Invalid department cover URL.')
            if role != 'leadership':
                field = rules[name]
                if (key if field == 'key' else row.get(field.split('__')[1])) != scope:
                    return bad('This record is outside your assigned workspace.', 403)
            records[key] = row
        validated[name] = records
    # Ensure the singleton exists before entering the write transaction. Updating
    # it first serializes PATCH writers and avoids SQLite read-to-write upgrades.
    versions = WorkspaceVersion.objects.filter(id=1)
    versions.get_or_create(id=1)
    with transaction.atomic():
        versions.update(revision=F('revision') + 1)
        collections = {}
        for name in names:
            model = COLLECTIONS[name]
            rows = model.objects.all()
            if name == 'events':
                rows = rows.filter(ACTIVE_EVENTS)
            if role != 'leadership':
                rows = scoped_rows(rows, rules[name], scope)
            records = validated.get(name, {})
            allowed = set(rows.filter(pk__in=records).values_list('pk', flat=True))
            if model.objects.filter(pk__in=records.keys() - allowed).exists():
                transaction.set_rollback(True)
                return bad('A record is outside your workspace or has been removed.', 403)
            if role != 'leadership' and set(removed.get(name, [])) - set(rows.values_list('pk', flat=True)):
                transaction.set_rollback(True)
                return bad('A record is outside your workspace.', 403)
            if name == 'events' and role == 'project-owner':
                existing = list(rows.filter(pk__in=records))
                locked = ('title', 'type', 'color', 'department', 'status')
                if len(existing) != len(records) or any(
                    row.data.get(field) != records[row.key].get(field) for row in existing for field in locked
                ):
                    transaction.set_rollback(True)
                    return bad('Only leadership can change event publishing and ownership.', 403)
            collections[name] = rows
        for name, rows in collections.items():
            records = validated.get(name, {})
            for key, row in records.items():
                COLLECTIONS[name].objects.update_or_create(key=key, defaults={'data': row})
            if name in ('applications', 'participants'):
                continue
            to_remove = rows.filter(pk__in=removed.get(name, [])) if merge else rows.exclude(pk__in=records)
            if name == 'events':
                for event in to_remove:
                    event.data = {**event.data, 'removed': True, 'registrationOpen': False}
                    event.save(update_fields=['data'])
            else:
                to_remove.delete()
        Activity.objects.create(message=str(values.get('message', 'Workspace updated.'))[:500])
        version = versions.get()
    return JsonResponse({'ok': True, 'revision': version.revision})

def valid_text(value, limit=150):
    return isinstance(value, str) and 0 < len(value.strip()) <= limit

@require_POST
def submit_application(request):
    value = body(request)
    if not value:
        return bad('Invalid request.')
    if not all(valid_text(value.get(field), 150) for field in ('name', 'email', 'department', 'program')):
        return bad('Complete required fields.')
    phone = value.get('phone')
    if not isinstance(phone, str) or not re.fullmatch(r'\+?[0-9 ().-]{7,24}', phone.strip()) or not 7 <= sum(c.isdigit() for c in phone) <= 15:
        return bad('Enter a valid phone number with 7 to 15 digits.')
    if '@' not in value['email'] or len(str(value.get('note', ''))) > 600:
        return bad('Invalid email or note.')
    if not Department.objects.filter(key=value['department']).exists():
        return bad('Unknown department.')
    if any(row.data.get('department') == value['department'] and row.data.get('email','').lower() == value['email'].lower() for row in Application.objects.all()):
        return bad('This email already has an application for this department.', 409)
    record = {'id': str(uuid.uuid4()), 'name': value['name'].strip(), 'email': value['email'].strip(),
              'department': value['department'], 'track': str(value.get('track',''))[:120],
              'program': value['program'].strip(), 'phone': phone.strip(), 'note': str(value.get('note',''))[:600], 'status': 'Pending'}
    Application.objects.create(key=record['id'], data=record)
    Activity.objects.create(message=f"New membership application from {record['name']}.")
    return JsonResponse({'record': record}, status=201)

@require_POST
def submit_registration(request):
    value = body(request)
    if not value or not all(valid_text(value.get(field), 150) for field in ('name', 'email', 'event')):
        return bad('Complete required fields.')
    if '@' not in value['email'] or value.get('role') not in ('Attendee', 'Volunteer'):
        return bad('Invalid registration.')
    from datetime import date
    try:
        event = Event.objects.filter(ACTIVE_EVENTS).get(key=value['event']).data
    except Event.DoesNotExist:
        return bad('Event not found.', 404)
    if event.get('status') != 'Published' or not event.get('registrationOpen') or event.get('date', '') < date.today().isoformat():
        return bad('Registration is closed.', 409)
    if any(row.data.get('event') == value['event'] and row.data.get('email','').lower() == value['email'].lower() for row in Participant.objects.all()):
        return bad('This email is already registered for this event.', 409)
    record = {'id': str(uuid.uuid4()), 'name': value['name'].strip(), 'email': value['email'].strip(),
              'event': value['event'], 'role': value['role'], 'status': 'Pending'}
    Participant.objects.create(key=record['id'], data=record)
    Activity.objects.create(message=f"{record['name']} registered for {event['title']}.")
    return JsonResponse({'record': record}, status=201)


def valid_url(value):
    if value == '':
        return True
    if not isinstance(value, str) or len(value) > 2048:
        return False
    try:
        URLValidator(schemes=['http', 'https'])(value)
    except ValidationError:
        return False
    return True


@never_cache
@require_http_methods(['PATCH'])
def site_settings(request):
    if not request.user.is_superuser:
        return bad('Super administrator access required.', 403)
    values = body(request)
    if values is None or set(values) != set(SiteSettingsForm.base_fields) or any(not isinstance(value, str) for value in values.values()):
        return bad('Invalid site settings.')
    form = SiteSettingsForm(values, instance=SiteSettings.objects.filter(pk=1).first() or SiteSettings())
    if not form.is_valid():
        return bad(' '.join(str(error) for errors in form.errors.values() for error in errors))
    form.save()
    return JsonResponse({'ok': True})


@never_cache
@require_http_methods(['GET', 'POST'])
def portal_accounts(request):
    if not request.user.is_superuser:
        return bad('Super administrator access required.', 403)
    if request.method == 'GET':
        accounts = PortalAccess.objects.order_by('user__username').values('user__username', 'role', 'scope')
        return JsonResponse({'accounts': list(accounts)})
    values = body(request) or {}
    username, role, scope = (values.get(key, '') for key in ('username', 'role', 'scope'))
    if not isinstance(username, str) or not re.fullmatch(r'[A-Za-z0-9_.@+-]{1,150}', username):
        return bad('Enter a valid username.')
    if not isinstance(role, str) or role not in PortalAccess.Role.values or not isinstance(scope, str):
        return bad('Choose a valid portal role and assignment.')
    if role == PortalAccess.Role.LEADER and not Department.objects.filter(pk=scope).exists():
        return bad('Choose an existing department.')
    if role == PortalAccess.Role.OWNER and not Event.objects.filter(pk=scope).filter(ACTIVE_EVENTS).exists():
        return bad('Choose an existing event.')
    token = secrets.token_urlsafe(32)
    try:
        with transaction.atomic():
            access = PortalAccess.objects.select_related('user').filter(user__username=username).first()
            if access:
                if access.user.is_superuser or access.user.is_staff:
                    return bad('This account is managed in Django.', 409)
                access.user.set_password(token)
                access.user.save(update_fields=['password'])
            else:
                user = get_user_model().objects.create_user(username=username, password=token)
                access = PortalAccess(user=user)
            access.role = role
            access.scope = scope if role != PortalAccess.Role.LEADERSHIP else ''
            access.save()
    except IntegrityError:
        return bad('This username is already used by another account.', 409)
    return JsonResponse({'token': token})


@never_cache
@require_http_methods(['GET', 'PATCH'])
def legacy_settings(request):
    if request.method == 'GET':
        settings = LegacySettings.objects.filter(pk=1).first()
        return JsonResponse({'entries': settings.entries if settings else default_legacy_entries()})
    if not request.user.is_superuser:
        return bad('Super administrator access required.', 403)
    values = body(request)
    try:
        entries = validate_legacy_entries(values.get('entries') if values else None)
    except ValidationError as error:
        return bad(error.messages[0])
    LegacySettings.objects.update_or_create(pk=1, defaults={'entries': entries})
    return JsonResponse({'entries': entries})


def department_cover_path(slug):
    # Only URL-safe department keys can point to a local cover.
    if re.fullmatch(r'[A-Za-z0-9_-]+', slug):
        return reverse('department-cover', kwargs={'slug': slug})
    return None


@never_cache
@require_http_methods(['GET', 'POST'])
def department_cover(request, slug):
    path = department_cover_path(slug)
    if request.method == 'GET':
        cover = DepartmentCover.objects.filter(department_id=slug, department__data__cover=path).first()
        if not cover:
            return bad('Cover image unavailable.', 404)
        return HttpResponse(bytes(cover.image), content_type=cover.content_type, headers={'X-Content-Type-Options': 'nosniff'})

    if portal_identity(request.user).get('role') != 'leadership':
        return bad('Leadership access required.', 403)
    try:
        data = request.body
    except RequestDataTooBig:
        return bad('The prepared image must be no larger than 4 MiB.', 413)
    if len(data) > MAX_COVER_BYTES:
        return bad('The prepared image must be no larger than 4 MiB.', 413)
    content_type = cover_content_type(data)
    if not content_type:
        return bad('Use a valid JPG, PNG, WebP, GIF, AVIF, or BMP image up to 24 megapixels.')

    versions = WorkspaceVersion.objects.filter(pk=1)
    versions.get_or_create(pk=1)
    with transaction.atomic():
        versions.update(revision=F('revision') + 1)
        department = Department.objects.filter(pk=slug).first()
        if not department:
            transaction.set_rollback(True)
            return bad('Department not found.', 404)
        DepartmentCover.objects.update_or_create(
            department=department, defaults={'image': data, 'content_type': content_type},
        )
        department.data = {**department.data, 'cover': path}
        department.save(update_fields=['data'])
        Activity.objects.create(message=f'{department.data.get("name", slug)[:400]} cover updated.')
    return JsonResponse({'cover': path})
