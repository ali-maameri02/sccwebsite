import os

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'Create the initial superuser from DJANGO_SUPERUSER_* environment variables.'

    def handle(self, *args, **options):
        password = os.environ.get('DJANGO_SUPERUSER_PASSWORD')
        if not password:
            return

        users = get_user_model()
        username = users.normalize_username(os.environ.get('DJANGO_SUPERUSER_USERNAME', 'admin').strip())
        email = os.environ.get('DJANGO_SUPERUSER_EMAIL', '').strip()
        user = users.objects.filter(username=username).first()
        if user is None:
            candidate = users(username=username, email=email, is_staff=True, is_superuser=True)
            try:
                candidate.full_clean(exclude=['password'], validate_unique=False)
                if not email:
                    raise ValidationError('DJANGO_SUPERUSER_EMAIL is required.')
                validate_password(password, candidate)
            except ValidationError as error:
                raise CommandError('Superuser setup failed: ' + '; '.join(error.messages)) from None

            user, created = users.objects.get_or_create(username=username, defaults={
                'email': users.objects.normalize_email(email),
                'password': make_password(password),
                'is_staff': True,
                'is_superuser': True,
            })
            if created:
                self.stdout.write(self.style.SUCCESS('Initial Django superuser created.'))
                return

        if not (user.is_active and user.is_staff and user.is_superuser):
            raise CommandError('Bootstrap username is taken by an account that cannot sign in as a superuser.')
        self.stdout.write('Django superuser already exists. Existing credentials were kept.')
