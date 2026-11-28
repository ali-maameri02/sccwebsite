from base64 import b64encode
from datetime import date
from io import BytesIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from PIL import Image

from .models import AiPreneurCheckIn, AiPreneurEvent, AiPreneurRegistration, PortalAccess

BASE = '/api/ai-preneur/'
TODAY = date(2026, 12, 1)
EVENT_DAY = date(2026, 12, 13)


class AiPreneurTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        users.create_superuser('admin', password='test-password')
        leader = users.create_user('leader', password='test-password')
        PortalAccess.objects.create(user=leader, role='leader', scope='it')

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.csrf = self.client.get('/api/csrf/').json()['csrfToken']
        self.payload = {
            'name': 'Test Participant', 'email': 'Participant@example.com', 'phone': '+213 555 000 000',
            'organization': 'University', 'profile': 'Student visitor', 'activities': ['Full Event Pass'], 'consent': True,
        }

    def send(self, path, payload, method='post', csrf=True):
        return getattr(self.client, method)(
            path, payload, content_type='application/json', HTTP_X_CSRFTOKEN=self.csrf if csrf else '',
            HTTP_ORIGIN='http://localhost:5174',
        )

    def login(self, username):
        response = self.send('/api/auth/login/', {'username': username, 'password': 'test-password'})
        self.assertEqual(response.status_code, 200)
        self.csrf = response.json()['csrfToken']

    def register(self, payload=None):
        with patch('clubapi.ai_preneur_api.timezone.localdate', return_value=TODAY):
            return self.send(BASE + 'registrations/', payload or self.payload)

    def test_public_content_and_csrf(self):
        self.assertEqual(self.client.get(BASE + 'event/').json()['name'], 'AI-PRENEUR')
        self.assertEqual(len(self.client.get(BASE + 'program/').json()), 15)
        self.assertEqual(len(self.client.get(BASE + 'speakers/').json()), 4)
        response = self.send(BASE + 'registrations/', self.payload, csrf=False)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()['code'], 'csrf_failed')
        denied = self.client.post(
            BASE + 'registrations/', self.payload, content_type='application/json',
            HTTP_X_CSRFTOKEN=self.csrf, HTTP_ORIGIN='https://untrusted.example',
        )
        self.assertEqual(denied.status_code, 403)

    def test_registration_validation_duplicate_and_status(self):
        self.assertEqual(self.register({**self.payload, 'phone': 'wrong'}).status_code, 400)
        self.assertEqual(self.register({**self.payload, 'consent': False}).status_code, 400)
        registration = self.register()
        self.assertEqual(registration.status_code, 201)
        self.assertEqual(self.register({**self.payload, 'email': 'participant@EXAMPLE.com'}).status_code, 409)
        self.assertEqual(AiPreneurRegistration.objects.count(), 1)
        self.assertNotIn('email', registration.json())
        code = registration.json()['code']
        self.assertEqual(self.send(BASE + 'registrations/status/', {'code': code, 'last_name': 'wrong'}).status_code, 404)
        response = self.send(BASE + 'registrations/status/', {'code': code, 'last_name': 'participant'})
        self.assertEqual(response.json()['status'], 'confirmed')
        self.assertEqual(self.client.get(BASE + 'participants/').status_code, 403)
        AiPreneurEvent.objects.update(registration_open=False)
        self.assertEqual(self.register({**self.payload, 'email': 'other@example.com'}).status_code, 409)

    def test_repeated_and_multiday_checkins(self):
        code = self.register().json()['code']
        pass_info = {'code': code, 'last_name': 'Participant'}
        with patch('clubapi.ai_preneur_api.timezone.localdate', return_value=TODAY):
            self.assertEqual(self.send(BASE + 'check-in/', pass_info).status_code, 400)
        with patch('clubapi.ai_preneur_api.timezone.localdate', return_value=EVENT_DAY):
            first = self.send(BASE + 'check-in/', pass_info)
            second = self.send(BASE + 'check-in/', pass_info)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertTrue(second.json()['duplicate'])
        self.assertEqual(first.json()['checked_at'], second.json()['checked_at'])
        self.login('admin')
        self.assertEqual(self.send(BASE + 'attendance/', {'code': code, 'day': '2026-12-14'}).status_code, 201)
        self.assertEqual(AiPreneurCheckIn.objects.count(), 2)
        stats = self.client.get(BASE + 'statistics/').json()
        self.assertEqual((stats['attendees'], stats['checkins']), (1, 2))
        self.assertEqual(self.client.get(BASE + 'participants/?q=participant').json()['total'], 1)

    def test_permissions_and_token_rotation(self):
        self.login('leader')
        old = self.csrf
        self.assertFalse(self.client.get(BASE + 'access/').json()['can_manage'])
        self.assertEqual(self.send(BASE + 'event/', {'registration_open': False}, 'patch').status_code, 403)
        self.login('admin')
        self.assertNotEqual(old, self.csrf)
        valid = self.csrf
        self.csrf = old
        self.assertEqual(self.send(BASE + 'event/', {'registration_open': False}, 'patch').status_code, 403)
        self.csrf = valid
        self.assertEqual(self.send(BASE + 'event/', {'registration_open': False}, 'patch').status_code, 200)
        self.assertEqual(self.send('/api/auth/logout/', {}).status_code, 200)
        self.assertEqual(self.send(BASE + 'registrations/', self.payload).json()['code'], 'csrf_failed')
        self.assertEqual(self.client.get(BASE + 'participants/').status_code, 403)

    def test_staff_manage_schedule_speakers_and_walkins(self):
        self.login('admin')
        speakers = self.client.get(BASE + 'speakers/').json()
        first = speakers[0]
        self.assertEqual(self.send(f"{BASE}speakers/{first['id']}/", {'published': False}, 'patch').status_code, 200)
        self.assertEqual(len(self.client.get(BASE + 'speakers/').json()), 3)
        self.assertEqual(len(self.client.get(BASE + 'speakers/?manage=1').json()), 4)
        item = self.client.get(BASE + 'program/').json()[0]
        self.assertEqual(self.send(f"{BASE}program/{item['id']}/", {'day': '2026-12-30'}, 'patch').status_code, 400)
        self.assertEqual(self.send(f"{BASE}program/{item['id']}/", {'title': 'Updated activity'}, 'patch').status_code, 200)
        walkin = {'name': 'Reception Guest', 'email': 'guest@example.com', 'organization': 'University', 'day': str(EVENT_DAY)}
        self.assertEqual(self.send(BASE + 'walk-in/', walkin).status_code, 201)
        self.assertEqual(self.send(BASE + 'walk-in/', walkin).status_code, 409)
        self.assertEqual(AiPreneurCheckIn.objects.count(), 1)
        participant = AiPreneurRegistration.objects.get()
        self.assertEqual(self.send(f'{BASE}participants/{participant.pk}/', {'status': 'cancelled'}, 'patch').status_code, 200)
        self.assertEqual(AiPreneurCheckIn.objects.count(), 1)

    def test_program_links_speaker_media_and_cover(self):
        self.login('admin')
        speaker = self.client.get(BASE + 'speakers/').json()[0]
        speaker_url = f"{BASE}speakers/{speaker['id']}/"
        image = BytesIO()
        Image.new('RGB', (16, 16)).save(image, format='PNG')
        photo = 'data:image/png;base64,' + b64encode(image.getvalue()).decode()
        website = 'https://example.com/profile'
        social = {
            'facebook': 'https://www.facebook.com/example',
            'github': 'https://github.com/example',
            'x': 'https://x.com/example',
        }
        self.assertEqual(self.send(speaker_url, {'photo': photo, 'website': website, **social}, 'patch').status_code, 200)
        self.assertEqual(self.send(speaker_url, {'github': 'ftp://example.com'}, 'patch').status_code, 400)
        self.assertEqual(self.send(speaker_url, {'website': 'ftp://example.com'}, 'patch').status_code, 400)
        self.assertEqual(self.send(speaker_url, {'photo': 'data:image/png;base64,YQ=='}, 'patch').status_code, 400)
        self.assertEqual(self.send(BASE + 'event/', {'hackathon_cover': photo}, 'patch').status_code, 200)

        item = next(row for row in self.client.get(BASE + 'program/').json() if row['title'] == 'Who Signs When AI Pays?')
        self.assertEqual(item['speakers'], [speaker['id']])
        item_url = f"{BASE}program/{item['id']}/"
        self.assertEqual(self.send(item_url, {'speakers': [99999]}, 'patch').status_code, 400)
        self.assertEqual(self.send(item_url, {'speakers': [speaker['id']], 'speaker': ''}, 'patch').status_code, 200)
        public = Client()
        self.assertEqual(public.get(BASE + 'event/').json()['hackathon_cover'], photo)
        profile = public.get(BASE + 'speakers/').json()[0]
        self.assertEqual((profile['photo'], profile['website']), (photo, website))
        self.assertEqual({key: profile[key] for key in social}, social)

        self.assertEqual(self.send(speaker_url, {'published': False}, 'patch').status_code, 200)
        public_item = next(row for row in public.get(BASE + 'program/?manage=1').json() if row['id'] == item['id'])
        self.assertEqual(public_item['speakers'], [])
        staff_item = next(row for row in self.client.get(BASE + 'program/?manage=1').json() if row['id'] == item['id'])
        self.assertEqual(staff_item['speakers'], [speaker['id']])
        self.assertEqual(self.send(BASE + 'event/', {'hackathon_cover': ''}, 'patch').status_code, 200)
        self.assertEqual(public.get(BASE + 'event/').json()['hackathon_cover'], '')

    def test_partner_marquee_update(self):
        public = Client()
        self.assertEqual(len(public.get(BASE + 'event/').json()['partner_logos']), 5)
        self.login('leader')
        self.assertEqual(self.send(BASE + 'event/', {'partner_logos': []}, 'patch').status_code, 403)
        self.login('admin')
        self.assertEqual(self.send(BASE + 'event/', {'partner_logos': [{}]}, 'patch').status_code, 400)
        invalid = [{'name': 'Partner', 'logo': 'ftp://example.com/logo.png'}]
        self.assertEqual(self.send(BASE + 'event/', {'partner_logos': invalid}, 'patch').status_code, 400)
        entries = [{'name': 'New partner', 'logo': 'https://example.com/logo.png'}, {'name': 'SCC', 'logo': ''}]
        self.assertEqual(self.send(BASE + 'event/', {'partner_logos': entries}, 'patch').status_code, 200)
        self.assertEqual(public.get(BASE + 'event/').json()['partner_logos'], entries)
        self.assertEqual(self.send(BASE + 'event/', {'partner_logos': []}, 'patch').status_code, 200)
        self.assertEqual(public.get(BASE + 'event/').json()['partner_logos'], [])

    def test_club_directory_updates_leaving_other_groups_untouched(self):
        public = Client()
        event_url = BASE + 'event/'
        original = public.get(event_url).json()
        image = BytesIO()
        Image.new('RGB', (16, 16)).save(image, format='PNG')
        logo = 'data:image/png;base64,' + b64encode(image.getvalue()).decode()
        guests = [{'name': 'Guest club', 'logo': logo}]
        participants = [{'name': 'Participating club'}]

        self.login('leader')
        self.assertEqual(self.send(event_url, {'guest_clubs': guests}, 'patch').status_code, 403)
        self.login('admin')
        self.assertEqual(self.send(event_url, {'guest_clubs': [{'logo': logo}]}, 'patch').status_code, 400)
        self.assertEqual(self.send(event_url, {'guest_clubs': guests}, 'patch').status_code, 200)
        self.assertEqual(self.send(event_url, {'participating_clubs': participants}, 'patch').status_code, 200)

        event = public.get(event_url).json()
        self.assertEqual(event['partner_logos'], original['partner_logos'])
        self.assertEqual(event['guest_clubs'], guests)
        self.assertEqual(event['participating_clubs'], [{'name': 'Participating club', 'logo': ''}])

    def test_hackathon_capacity_enforced_per_normalized_club(self):
        AiPreneurEvent.objects.update(hackathon_per_club=1)
        delegation = {
            **self.payload, 'profile': 'Hackathon participant', 'club': 'Code Team',
            'activities': ['BankTech AI & Deep Tech Hackathon'],
        }
        self.assertEqual(self.register(delegation).status_code, 201)
        self.assertEqual(self.register({**delegation, 'club': 'code   team', 'email': 'second@example.com'}).status_code, 409)
