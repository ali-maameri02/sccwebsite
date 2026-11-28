from uuid import UUID

from django.db import transaction
from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny, BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from .ai_preneur_serializers import (
    HACKATHON, CheckInSerializer, EventSerializer, ParticipantSerializer, PassSerializer,
    ProgramSerializer, RegistrationSerializer, RegistrationStatusSerializer, SpeakerSerializer, WalkInSerializer,
)
from .models import AiPreneurCheckIn, AiPreneurEvent, AiPreneurRegistration
from .portal import portal_identity

SLUG = 'ai-preneur'


def can_manage(user):
    identity = portal_identity(user)
    return identity.get('role') == 'leadership' or (
        user.is_authenticated and user.has_perm('clubapi.manage_ai_preneur')
    )


class Staff(BasePermission):
    def has_permission(self, request, view):
        return can_manage(request.user)


class StaffOrReadOnly(Staff):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or super().has_permission(request, view)


@method_decorator([never_cache, csrf_protect], name='dispatch')
class EventAPI(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]


def event_record(write=False):
    events = AiPreneurEvent.objects.filter(pk=SLUG)
    if write:
        # Acquire the write lock before reading counters or capacity on SQLite and PostgreSQL.
        events.update(revision=F('revision') + 1)
    return get_object_or_404(events)


def is_open(event):
    return event.registration_open and timezone.localdate() <= event.registration_deadline


def public_pass(registration):
    return {'code': registration.code, 'name': registration.name, 'status': registration.status}


def active_registrations(event):
    return event.registrations.filter(status='confirmed')


def capacity_error(event, rows, values):
    if event.capacity and rows.count() >= event.capacity:
        return 'The event has reached capacity.'
    club = values.get('club_key', '')
    if not club:
        return None
    delegation = rows.filter(club_key=club)
    if not delegation.exists() and rows.exclude(club_key='').values('club_key').distinct().count() >= event.max_clubs:
        return 'The event has reached its club limit.'
    if delegation.count() >= event.members_per_club:
        return 'This club has reached its delegation limit.'
    if HACKATHON in values['activities'] and sum(
        HACKATHON in activities for activities in delegation.values_list('activities', flat=True)
    ) >= event.hackathon_per_club:
        return 'This club has reached its hackathon limit.'
    return None


class EventView(EventAPI):
    permission_classes = [StaffOrReadOnly]

    def get(self, request):
        event = event_record()
        return Response({**EventSerializer(event).data, 'registration_available': is_open(event)})

    @transaction.atomic
    def patch(self, request):
        event = event_record(write=True)
        serializer = EventSerializer(event, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({**serializer.data, 'registration_available': is_open(event)})


class AccessView(EventAPI):
    def get(self, request):
        return Response({'authenticated': request.user.is_authenticated, 'can_manage': can_manage(request.user)})


class RegistrationView(EventAPI):
    @transaction.atomic
    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        event = event_record(write=True)
        if not is_open(event):
            return Response({'error': 'Registration is closed.'}, status=409)
        if event.registrations.filter(email=values['email']).exists():
            return Response({'error': 'A registration already exists for this email.'}, status=409)
        if values.get('club'):
            values['club_key'] = ' '.join(values['organization'].casefold().split()) + '|' + ' '.join(values['club'].casefold().split())
        error = capacity_error(event, active_registrations(event), values)
        if error:
            return Response({'error': error}, status=409)
        registration = AiPreneurRegistration.objects.create(event=event, **values)
        return Response(public_pass(registration), status=201)


def find_pass(event, payload):
    serializer = PassSerializer(data=payload)
    serializer.is_valid(raise_exception=True)
    values = serializer.validated_data
    registration = event.registrations.filter(code=values['code']).first()
    if not registration or registration.name.split()[-1].casefold() != values['last_name'].casefold():
        raise NotFound('No matching pass was found.')
    return registration


class RegistrationStatusView(EventAPI):
    def post(self, request):
        registration = find_pass(event_record(), request.data)
        return Response(public_pass(registration))


def checkin_day(event, day=None):
    day = day or timezone.localdate()
    if not event.starts_on <= day <= event.ends_on:
        raise ValidationError({'error': 'Check-in is available only for dates within the event.'})
    return day


def record_checkin(registration, day, operator=None):
    if registration.status != 'confirmed':
        raise ValidationError({'error': 'Only confirmed registrations can check in.'})
    checkin, created = AiPreneurCheckIn.objects.get_or_create(
        registration=registration, day=day, defaults={'operator': operator},
    )
    return Response({'day': checkin.day, 'checked_at': checkin.checked_at, 'duplicate': not created}, status=201 if created else 200)


class PublicCheckInView(EventAPI):
    @transaction.atomic
    def post(self, request):
        event = event_record(write=True)
        registration = find_pass(event, request.data)
        return record_checkin(registration, checkin_day(event))


class StaffCheckInView(EventAPI):
    permission_classes = [Staff]

    def get(self, request):
        rows = AiPreneurCheckIn.objects.filter(registration__event=event_record()).order_by('-checked_at')
        return Response(list(rows.values('registration__name', 'registration__code', 'day', 'checked_at')[:100]))

    @transaction.atomic
    def post(self, request):
        serializer = CheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = event_record(write=True)
        registration = get_object_or_404(event.registrations, code=serializer.validated_data['code'])
        return record_checkin(registration, checkin_day(event, serializer.validated_data.get('day')), request.user)


class WalkInView(EventAPI):
    permission_classes = [Staff]

    @transaction.atomic
    def post(self, request):
        serializer = WalkInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = event_record(write=True)
        values = serializer.validated_data
        day = checkin_day(event, values.pop('day', None))
        values['email'] = values['email'].casefold()
        if event.registrations.filter(email=values['email']).exists():
            return Response({'error': 'This email is already registered. Check in the existing pass.'}, status=409)
        error = capacity_error(event, active_registrations(event), values)
        if error:
            return Response({'error': error}, status=409)
        registration = AiPreneurRegistration.objects.create(
            event=event, source='walkin', profile='Student visitor', activities=['Full Event Pass'], **values,
        )
        return record_checkin(registration, day, request.user)


class ParticipantsView(EventAPI):
    permission_classes = [Staff]

    def get(self, request):
        rows = event_record().registrations.prefetch_related('checkins').order_by('-created_at', '-pk')
        search = request.query_params.get('q', '').strip()[:160]
        if search:
            matches = Q(name__icontains=search) | Q(email__icontains=search) | Q(club__icontains=search) | Q(organization__icontains=search)
            try:
                matches |= Q(code=UUID(search))
            except ValueError:
                pass
            rows = rows.filter(matches)
        try:
            page = max(1, min(100_000, int(request.query_params.get('page', 1))))
        except ValueError:
            raise ValidationError({'error': 'Enter a valid page number.'})
        start = (page - 1) * 50
        return Response({'items': ParticipantSerializer(rows[start:start + 50], many=True).data, 'total': rows.count()})


class ParticipantView(EventAPI):
    permission_classes = [Staff]

    @transaction.atomic
    def patch(self, request, pk):
        event = event_record(write=True)
        row = get_object_or_404(event.registrations, pk=pk)
        serializer = RegistrationStatusSerializer(row, data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data['status'] == 'confirmed' and row.status != 'confirmed':
            error = capacity_error(event, active_registrations(event), {'club_key': row.club_key, 'activities': row.activities})
            if error:
                return Response({'error': error}, status=409)
        serializer.save()
        return Response(ParticipantSerializer(row).data)


class StatsView(EventAPI):
    def get(self, request):
        event = event_record()
        registrations = active_registrations(event)
        checkins = AiPreneurCheckIn.objects.filter(registration__event=event)
        result = {
            'registered': registrations.count(),
            'attendees': checkins.values('registration_id').distinct().count(),
            'confirmed_attendees': checkins.filter(registration__status='confirmed').values('registration_id').distinct().count(),
            'by_day': list(checkins.values('day').annotate(total=Count('pk')).order_by('day')),
        }
        if can_manage(request.user):
            result['cancelled'] = event.registrations.filter(status='cancelled').count()
            result['checkins'] = checkins.count()
        return Response(result)


class ContentView(EventAPI):
    permission_classes = [StaffOrReadOnly]

    def get(self, request):
        event = event_record()
        rows = getattr(event, self.collection).all()
        manage = request.query_params.get('manage') == '1' and can_manage(request.user)
        if not manage:
            rows = rows.filter(published=True)
        if self.collection == 'program':
            rows = rows.prefetch_related('speakers')
        return Response(self.serializer(rows, many=True, context={'manage': manage}).data)

    @transaction.atomic
    def post(self, request):
        event = event_record(write=True)
        serializer = self.serializer(data=request.data, context={'event': event, 'manage': True})
        serializer.is_valid(raise_exception=True)
        serializer.save(event=event)
        return Response(serializer.data, status=201)


class ContentItemView(EventAPI):
    permission_classes = [Staff]

    @transaction.atomic
    def patch(self, request, pk):
        event = event_record(write=True)
        item = get_object_or_404(getattr(event, self.collection), pk=pk)
        serializer = self.serializer(item, data=request.data, partial=True, context={'event': event, 'manage': True})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class SpeakersView(ContentView):
    collection = 'speakers'
    serializer = SpeakerSerializer


class SpeakerView(ContentItemView):
    collection = 'speakers'
    serializer = SpeakerSerializer


class ProgramView(ContentView):
    collection = 'program'
    serializer = ProgramSerializer


class ProgramItemView(ContentItemView):
    collection = 'program'
    serializer = ProgramSerializer
