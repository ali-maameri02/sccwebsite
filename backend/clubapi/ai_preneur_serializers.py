import base64
import binascii
import io
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from PIL import Image

from rest_framework import serializers

from .models import AiPreneurCheckIn, AiPreneurEvent, AiPreneurProgramItem, AiPreneurRegistration, AiPreneurSpeaker

HACKATHON = 'BankTech AI & Deep Tech Hackathon'
ACTIVITIES = ['Full Event Pass', 'Conference & Exhibition', 'Expert Workshops', HACKATHON]
PROFILES = ['Club delegate', 'Hackathon participant', 'Student visitor', 'Speaker / guest']


class WebURLField(serializers.URLField):
    default_validators = [URLValidator(schemes=['http', 'https'])]


class PictureField(serializers.CharField):
    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if len(value) > self.max_length:
            self.fail('max_length', max_length=self.max_length)
        match = re.fullmatch(r'data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)', value)
        if match:
            try:
                raw = base64.b64decode(match[2], validate=True)
                with Image.open(io.BytesIO(raw)) as image:
                    if image.format != match[1].upper() or image.width * image.height > 16_000_000:
                        raise ValueError
                    image.verify()
            except (binascii.Error, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
                raise serializers.ValidationError('Upload a valid JPG, PNG or WebP image.')
        else:
            try:
                if len(value) > 2048:
                    raise DjangoValidationError('URL is too long.')
                URLValidator(schemes=['http', 'https'])(value)
            except DjangoValidationError:
                raise serializers.ValidationError('Enter an HTTP or HTTPS image URL or upload an image.')
        return value


def picture_field():
    return PictureField(required=False, allow_blank=True, max_length=1_400_000)


class OrganizationLogoSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    # 64 KiB of image data per entry keeps a full group below Django's request limit.
    logo = PictureField(required=False, allow_blank=True, max_length=87_408, default='')

    def validate(self, entry):
        if 'name' not in entry:
            raise serializers.ValidationError({'name': 'Enter a name for this organization.'})
        return {'name': entry['name'], 'logo': entry.get('logo', '')}


class EventSerializer(serializers.ModelSerializer):
    partner_logos = OrganizationLogoSerializer(many=True, required=False, max_length=24)
    guest_clubs = OrganizationLogoSerializer(many=True, required=False, max_length=24)
    participating_clubs = OrganizationLogoSerializer(many=True, required=False, max_length=24)
    hackathon_cover = picture_field()

    class Meta:
        model = AiPreneurEvent
        exclude = ('revision',)
        read_only_fields = ('slug',)

    def validate(self, values):
        event = self.instance
        start = values.get('starts_on', event.starts_on)
        end = values.get('ends_on', event.ends_on)
        if not 0 <= (end - start).days <= 30:
            raise serializers.ValidationError('Choose a valid event date range of up to 31 days.')
        if values.get('registration_deadline', event.registration_deadline) > end:
            raise serializers.ValidationError('The registration deadline cannot be after the event.')
        if values.get('hackathon_per_club', event.hackathon_per_club) > values.get('members_per_club', event.members_per_club):
            raise serializers.ValidationError('Hackathon seats cannot exceed the number of members per club.')
        if event.program.exclude(day__range=(start, end)).exists() or AiPreneurCheckIn.objects.filter(
            registration__event=event,
        ).exclude(day__range=(start, end)).exists():
            raise serializers.ValidationError('The date range must include existing program items and check-ins.')
        return values


class RegistrationSerializer(serializers.ModelSerializer):
    profile = serializers.ChoiceField(choices=PROFILES)
    activities = serializers.ListField(child=serializers.ChoiceField(choices=ACTIVITIES), allow_empty=False, max_length=4)
    phone = serializers.CharField(max_length=30)

    class Meta:
        model = AiPreneurRegistration
        fields = ('name', 'email', 'phone', 'organization', 'profile', 'club', 'student_id', 'activities', 'consent')

    def validate_email(self, value):
        return value.casefold()

    def validate_phone(self, value):
        digits = re.sub(r'\D', '', value)
        if not re.fullmatch(r'\+?[0-9 ().-]+', value) or not 7 <= len(digits) <= 15:
            raise serializers.ValidationError('Enter a valid phone number.')
        return value

    def validate(self, values):
        if not values.get('consent'):
            raise serializers.ValidationError('Accept the participant terms to continue.')
        if len(set(values['activities'])) != len(values['activities']):
            raise serializers.ValidationError('Choose each activity once.')
        if (HACKATHON in values['activities'] or values['profile'] in ('Club delegate', 'Hackathon participant')) and not values.get('club'):
            raise serializers.ValidationError('Enter the name of your computer science club.')
        if values['profile'] == 'Hackathon participant' and HACKATHON not in values['activities']:
            raise serializers.ValidationError('Select the Hackathon activity for this participation profile.')
        return values


class WalkInSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    organization = serializers.CharField(max_length=160)
    day = serializers.DateField(required=False)


class PassSerializer(serializers.Serializer):
    code = serializers.UUIDField()
    last_name = serializers.CharField(max_length=120)


class CheckInSerializer(serializers.Serializer):
    code = serializers.UUIDField()
    day = serializers.DateField(required=False)


class RegistrationStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = AiPreneurRegistration
        fields = ('status',)
        extra_kwargs = {'status': {'required': True}}


class ParticipantSerializer(serializers.ModelSerializer):
    checkins = serializers.SlugRelatedField(many=True, read_only=True, slug_field='day')

    class Meta:
        model = AiPreneurRegistration
        exclude = ('club_key', 'event')


class SpeakerSerializer(serializers.ModelSerializer):
    photo = picture_field()
    linkedin = WebURLField(required=False, allow_blank=True, max_length=2048)
    instagram = WebURLField(required=False, allow_blank=True, max_length=2048)
    facebook = WebURLField(required=False, allow_blank=True, max_length=2048)
    github = WebURLField(required=False, allow_blank=True, max_length=2048)
    x = WebURLField(required=False, allow_blank=True, max_length=2048)
    website = WebURLField(required=False, allow_blank=True, max_length=2048)

    class Meta:
        model = AiPreneurSpeaker
        exclude = ('event',)


class ProgramSerializer(serializers.ModelSerializer):
    time = serializers.TimeField(format='%H:%M')
    speakers = serializers.PrimaryKeyRelatedField(many=True, required=False, queryset=AiPreneurSpeaker.objects.none())

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        event = self.context.get('event')
        if event is not None:
            self.fields['speakers'].child_relation.queryset = event.speakers.all()

    def to_representation(self, instance):
        values = super().to_representation(instance)
        if not self.context.get('manage'):
            values['speakers'] = [speaker.pk for speaker in instance.speakers.all() if speaker.published]
        return values

    class Meta:
        model = AiPreneurProgramItem
        exclude = ('event',)

    def validate_day(self, value):
        event = self.context['event']
        if not event.starts_on <= value <= event.ends_on:
            raise serializers.ValidationError('Choose a date within the event program.')
        return value

    def validate_end(self, value):
        if not re.fullmatch(r'(?:[01][0-9]|2[0-3]):[0-5][0-9]|[1-9][0-9]?H', value):
            raise serializers.ValidationError('Use HH:MM or a duration such as 48H.')
        return value
