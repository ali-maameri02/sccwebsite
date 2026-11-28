from io import BytesIO

from PIL import Image

from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from .models import Activity, Application, Department, DepartmentCover, DepartmentPlan, Event, Member, Participant, PortalAccess, WorkspaceVersion
from .settings_form import SiteSettingsForm


class WorkspaceApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        users.create_superuser('staff', password='test-password')
        PortalAccess.objects.create(user=users.create_user('leader', password='test-password'), role='leader', scope='it')
        PortalAccess.objects.create(user=users.create_user('owner', password='test-password'), role='project-owner', scope='draft')
        Department.objects.create(key='it', data={'slug': 'it'})
        Department.objects.create(key='media', data={'slug': 'media'})
        Member.objects.create(key='it-member', data={'id': 'it-member', 'department': 'it'})
        Member.objects.create(key='media-member', data={'id': 'media-member', 'department': 'media'})
        users.create_user('member', password='test-password')
        Event.objects.create(key='draft', data={'id': 'draft', 'status': 'Draft'})
        Event.objects.create(key='published', data={'id': 'published', 'status': 'Published'})
        Member.objects.create(key='existing', data={'id': 'existing'})
        Application.objects.create(key='public', data={'id': 'public'})

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)

    def token(self):
        return self.client.get('/api/csrf/').json()['csrfToken']

    def login(self, token, username='staff', **extra):
        return self.client.post(
            '/api/auth/login/', {'username': username, 'password': 'test-password'},
            content_type='application/json', HTTP_X_CSRFTOKEN=token, **extra,
        )

    def patch(self, token, changes, **options):
        return self.client.patch(
            '/api/workspace/', {'changes': changes, **options}, content_type='application/json',
            HTTP_X_CSRFTOKEN=token,
        )

    def test_login_rotation_patch_and_logout(self):
        original = self.token()
        login = self.login(original)
        self.assertEqual(login.status_code, 200)
        token = login.json()['csrfToken']
        changes = {'plans': {'it': [{'id': 'task', 'title': 'Plan'}]}, 'applications': []}
        denied = self.patch(original, changes)
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.json()['code'], 'csrf_failed')
        self.assertFalse(DepartmentPlan.objects.exists())
        self.assertEqual(self.patch(token, changes).json(), {'ok': True, 'revision': 2})
        result = self.client.get('/api/workspace/')
        self.assertIn('no-store', result.headers['Cache-Control'])
        self.assertEqual(result.json()['data']['plans'], changes['plans'])
        self.assertTrue(Application.objects.filter(key='public').exists())
        self.assertTrue(self.client.get('/api/auth/session/').json()['authenticated'])
        self.assertEqual(self.client.post('/api/auth/logout/', HTTP_X_CSRFTOKEN=token).status_code, 200)
        self.assertFalse(self.client.get('/api/auth/session/').json()['authenticated'])
        self.assertEqual(self.patch(token, changes).status_code, 403)

    def test_validation_cannot_partially_replace_workspace(self):
        token = self.login(self.token()).json()['csrfToken']
        revision = WorkspaceVersion.objects.create().revision
        for changes in (
            {'members': [], 'events': [{'id': 'x' * 129}]},
            {'members': [], 'tasks': {'draft': None}},
            {'members': [{'id': 'same'}, {'id': 'same'}]},
        ):
            with self.subTest(changes=changes):
                self.assertEqual(self.patch(token, changes).status_code, 400)
                self.assertTrue(Member.objects.filter(key='existing').exists())
                self.assertEqual(WorkspaceVersion.objects.get(id=1).revision, revision)
                self.assertFalse(Activity.objects.exists())

    def test_public_and_non_staff_authorization(self):
        token = self.token()
        self.assertEqual(self.login('').json()['code'], 'csrf_failed')
        self.assertEqual(self.login(token, HTTP_ORIGIN='https://untrusted.example').status_code, 403)
        self.assertEqual(self.login(token, username='member').status_code, 403)
        self.client.force_login(get_user_model().objects.get(username='member'))
        public = self.client.get('/api/workspace/').json()['data']
        self.assertEqual([event['id'] for event in public['events']], ['published'])
        self.assertEqual(public['members'], [])
        self.assertEqual(public['applications'], [])
        denied = self.patch(self.token(), {'members': []})
        self.assertEqual(denied.status_code, 403)
        self.assertNotIn('code', denied.json())

    def test_department_scope_for_reads_updates_and_removals(self):
        identity = self.login(self.token(), 'leader').json()
        self.assertEqual((identity['role'], identity['scope']), ('leader', 'it'))
        token = identity['csrfToken']
        data = self.client.get('/api/workspace/').json()['data']
        self.assertEqual([row['id'] for row in data['members']], ['it-member'])
        self.assertNotIn('totalUsers', data)
        for changes, removed in (
            ({'members': [{'id': 'media-member', 'department': 'it'}]}, {}),
            ({}, {'members': ['media-member']}),
            ({'events': [{'id': 'draft', 'status': 'Published'}]}, {}),
        ):
            self.assertEqual(self.patch(token, changes, merge=True, removed=removed).status_code, 403)
        self.assertEqual(self.patch(
            token, {'members': [{'id': 'new-it', 'department': 'it'}]}, merge=True,
        ).status_code, 200)
        self.assertEqual(Member.objects.get(pk='media-member').data['department'], 'media')
        self.assertTrue(Member.objects.filter(pk='it-member').exists())

    def test_event_owner_cannot_publish_and_removed_event_is_retained(self):
        token = self.login(self.token(), 'owner').json()['csrfToken']
        data = self.client.get('/api/workspace/').json()['data']
        self.assertIn('draft', [event['id'] for event in data['events']])
        self.assertEqual(self.patch(token, {'events': [{'id': 'draft', 'status': 'Published'}]}, merge=True).status_code, 403)
        self.assertEqual(self.patch(token, {'events': [{'id': 'draft', 'status': 'Draft', 'details': 'Agenda', 'website': 'https://example.com'}]}, merge=True).status_code, 200)
        Participant.objects.create(key='ticket', data={'id': 'ticket', 'event': 'draft'})
        token = self.login(self.token()).json()['csrfToken']
        self.assertEqual(self.patch(token, {}, merge=True, removed={'events': ['draft']}).status_code, 200)
        self.assertTrue(Event.objects.get(pk='draft').data['removed'])
        self.assertTrue(Participant.objects.filter(pk='ticket').exists())
        self.assertNotIn('draft', [event['id'] for event in self.client.get('/api/workspace/').json()['data']['events']])
        self.assertEqual(self.patch(token, {'events': [{'id': 'draft', 'status': 'Published'}]}, merge=True).status_code, 403)

    def test_superuser_issues_and_rotates_a_token_and_edits_site(self):
        token = self.login(self.token()).json()['csrfToken']
        settings = dict.fromkeys(SiteSettingsForm.base_fields, '')
        settings.update(email='club@example.org', accent='#123456', about_title='Our club')
        self.assertEqual(self.client.patch('/api/site-settings/', settings, content_type='application/json', HTTP_X_CSRFTOKEN=token).status_code, 200)
        public = Client().get('/api/workspace/').json()['data']
        self.assertEqual(public['site'], settings)
        self.assertNotIn('totalUsers', public)
        values = {'username': 'president', 'role': 'leadership'}
        path = '/api/auth/accounts/'

        def issue():
            response = self.client.post(path, values, content_type='application/json', HTTP_X_CSRFTOKEN=token)
            self.assertEqual(response.status_code, 200)
            return response.json()['token']

        original = issue()
        account = Client(enforce_csrf_checks=True)
        csrf = account.get('/api/csrf/').json()['csrfToken']

        def sign_in(secret):
            return account.post('/api/auth/login/', {'username': 'president', 'password': secret},
                                content_type='application/json', HTTP_X_CSRFTOKEN=csrf)

        signed_in = sign_in(original)
        self.assertEqual(signed_in.json()['role'], 'leadership')
        self.assertEqual(account.get(path).status_code, 403)
        self.assertEqual(account.patch('/api/site-settings/', settings, content_type='application/json',
                                       HTTP_X_CSRFTOKEN=signed_in.json()['csrfToken']).status_code, 403)
        replacement = issue()
        self.assertNotEqual(original, replacement)
        self.assertFalse(account.get('/api/auth/session/').json()['authenticated'])
        csrf = account.get('/api/csrf/').json()['csrfToken']
        self.assertEqual(sign_in(original).status_code, 403)
        self.assertEqual(sign_in(replacement).status_code, 200)

    def test_join_phone_is_required_and_private(self):
        token = self.token()
        values = {'name': 'Applicant', 'email': 'student@example.org', 'department': 'it', 'program': 'CS'}
        path = '/api/applications/'
        def submit(data):
            return self.client.post(path, data, content_type='application/json', HTTP_X_CSRFTOKEN=token)
        self.assertEqual(submit(values).status_code, 400)
        self.assertEqual(submit({**values, 'phone': 'invalid'}).status_code, 400)
        response = submit({**values, 'phone': '+213 555 123 456'})
        self.assertEqual(response.status_code, 201)
        record = response.json()['record']
        self.assertEqual(Application.objects.get(pk=record['id']).data['phone'], '+213 555 123 456')
        self.assertEqual(self.client.get('/api/workspace/').json()['data']['applications'], [])

    def test_legacy_profiles_are_public_and_only_superusers_can_change_them(self):
        path = '/api/legacy/'
        original = self.client.get(path).json()['entries']
        self.assertEqual(original[0]['name'], 'Rania Bensalem')
        entry = {'name': 'Club Founder', 'role': 'President', 'quote': 'Build together.',
                 'image': 'https://example.org/portrait.webp'}

        def save(token, entries):
            return self.client.patch(path, {'entries': entries}, content_type='application/json',
                                     HTTP_X_CSRFTOKEN=token)

        token = self.login(self.token(), 'leader').json()['csrfToken']
        self.assertEqual(save(token, [entry]).status_code, 403)
        token = self.login(self.token()).json()['csrfToken']
        self.assertEqual(save('', [entry]).status_code, 403)
        self.assertEqual(save(token, [entry]).status_code, 200)
        self.assertEqual(Client().get(path).json()['entries'], [entry])

        for image in ('javascript:alert(1)', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AAAA'):
            self.assertEqual(save(token, [{**entry, 'image': image}]).status_code, 400)
        self.assertEqual(Client().get(path).json()['entries'], [entry])
        portrait = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII='
        uploaded = {**entry, 'name': 'Second Founder', 'image': portrait}
        self.assertEqual(save(token, [uploaded, entry]).status_code, 200)
        self.assertEqual(Client().get(path).json()['entries'], [uploaded, entry])
        self.assertEqual(save(token, []).status_code, 200)
        self.assertEqual(Client().get(path).json()['entries'], [])

    def test_department_cover_upload_stores_and_serves_image_bytes(self):
        path = '/api/departments/it/cover/'
        self.assertEqual(self.client.get(path).status_code, 404)
        image = Image.new('RGB', (20, 10), 'orange')
        output = BytesIO()
        image.save(output, format='BMP')
        bmp = output.getvalue()

        def upload(token, data):
            return self.client.post(path, data, content_type='application/octet-stream', HTTP_X_CSRFTOKEN=token)

        token = self.login(self.token(), 'leader').json()['csrfToken']
        self.assertEqual(upload(token, bmp).status_code, 403)
        token = self.login(self.token()).json()['csrfToken']
        self.assertEqual(upload('', bmp).status_code, 403)
        self.assertEqual(upload(token, b'<svg/>').status_code, 400)
        self.assertEqual(upload(token, b'x' * (4 * 1024 * 1024 + 1)).status_code, 413)
        self.assertEqual(upload(token, bmp).json(), {'cover': path})
        self.assertEqual(bytes(DepartmentCover.objects.get(department_id='it').image), bmp)
        response = Client().get(path)
        self.assertEqual(response.content, bmp)
        self.assertEqual(response.headers['Content-Type'], 'image/bmp')
        for format in ('PNG', 'JPEG', 'WEBP', 'GIF', 'AVIF'):
            with self.subTest(format=format):
                output = BytesIO()
                image.save(output, format=format)
                self.assertEqual(upload(token, output.getvalue()).status_code, 200)
                self.assertEqual(Client().get(path).content, output.getvalue())
        self.assertEqual(self.patch(token, {'departments': [{'slug': 'it', 'cover': path, 'name': 'Updated'}]}, merge=True).status_code, 200)
        self.assertEqual(self.patch(token, {'departments': [{'slug': 'it', 'cover': 'https://example.org/cover.webp'}]}, merge=True).status_code, 200)
        self.assertTrue(DepartmentCover.objects.filter(department_id='it').exists())
        self.assertEqual(Client().get(path).status_code, 404)
