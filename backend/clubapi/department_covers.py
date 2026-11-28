from io import BytesIO
from struct import error as StructError

from PIL import Image

MAX_COVER_BYTES = 4 * 1024 * 1024
COVER_TYPES = {
    'JPEG': 'image/jpeg', 'PNG': 'image/png', 'WEBP': 'image/webp',
    'GIF': 'image/gif', 'AVIF': 'image/avif', 'BMP': 'image/bmp',
}


def cover_content_type(data):
    try:
        with Image.open(BytesIO(data), formats=list(COVER_TYPES)) as image:
            if image.width * image.height > 24_000_000:
                return None
            image.verify()
        with Image.open(BytesIO(data), formats=list(COVER_TYPES)) as image:
            image.load()
            return COVER_TYPES[image.format]
    except (OSError, ValueError, SyntaxError, EOFError, StructError, Image.DecompressionBombError):
        return None
