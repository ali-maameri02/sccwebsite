import base64
import binascii
import re

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator


def default_legacy_entries():
    return [
        {'name': 'Rania Bensalem', 'role': 'President · 2024—25',
         'quote': 'The best technology starts with people who are brave enough to learn together.', 'image': ''},
        {'name': 'Ilyes Benamar', 'role': 'Co-founder · 2019',
         'quote': 'We started SCC to turn curiosity into confidence, one project at a time.', 'image': ''},
        {'name': 'Meriem Haddad', 'role': 'Former President · 2022—23',
         'quote': 'Community is the operating system behind every meaningful innovation.', 'image': ''},
    ]


IMAGE_SIZE = 350 * 1024
IMAGE_PATTERN = re.compile(r'data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)')


def validate_legacy_image(image):
    if not image:
        return
    if not image.startswith('data:'):
        if len(image) > 2048:
            raise ValidationError('Photo URLs must be 2048 characters or fewer.')
        URLValidator(schemes=['http', 'https'])(image)
        return
    match = IMAGE_PATTERN.fullmatch(image)
    if not match:
        raise ValidationError('Upload a JPG, PNG, or WebP image.')
    mime, encoded = match.groups()
    try:
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ValidationError('Invalid image data.')
    valid = {
        'jpeg': data.startswith(b'\xff\xd8\xff'),
        'png': data.startswith(b'\x89PNG\r\n\x1a\n'),
        'webp': data.startswith(b'RIFF') and data[8:12] == b'WEBP',
    }
    if not valid[mime] or len(data) > IMAGE_SIZE:
        raise ValidationError('Upload a valid image no larger than 350 KB.')


def validate_legacy_entries(entries):
    if not isinstance(entries, list) or len(entries) > 30:
        raise ValidationError('Provide up to 30 legacy entries.')
    limits = {'name': 100, 'role': 100, 'quote': 500}
    normalized = []
    for index, entry in enumerate(entries, 1):
        if not isinstance(entry, dict) or set(entry) != {*limits, 'image'} or not all(isinstance(value, str) for value in entry.values()):
            raise ValidationError(f'Entry {index} has invalid fields.')
        entry = {key: value.strip() for key, value in entry.items()}
        for key, limit in limits.items():
            if len(entry[key]) > limit or (key != 'quote' and not entry[key]):
                raise ValidationError(f'Entry {index} needs a valid {key} (up to {limit} characters).')
        try:
            validate_legacy_image(entry['image'])
        except ValidationError as error:
            raise ValidationError(f'Entry {index}: {error.messages[0]}')
        normalized.append(entry)
    if sum(len(entry['image']) for entry in normalized) > 2 * 1024 * 1024:
        raise ValidationError('The combined photos are too large. Use hosted image URLs or smaller uploads.')
    return normalized
