import struct
import zlib
from collections.abc import Iterator

from app.core.errors import AppError

SOI = b"\xff\xd8"
EOI = b"\xff\xd9"
SOS = 0xDA
APP0 = 0xE0
APP1 = 0xE1
APP14 = 0xEE
LAST_APP = 0xEF
COMMENT = 0xFE
STANDALONE = frozenset({0x01, *range(0xD0, 0xD8)})
STUFFED = frozenset({0x00, *range(0xD0, 0xD8)})
EXIF = b"Exif\x00\x00"
ORIENTATION_TAG = 0x0112
SHORT = 3
ENTRY_BYTES = 12
NORMAL = 1
ORIENTATIONS = range(1, 9)
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_KEPT = frozenset(
    {b"IHDR", b"PLTE", b"IDAT", b"IEND", b"tRNS", b"gAMA", b"cHRM", b"sRGB", b"sBIT"}
)
PNG_FRAME_BYTES = 12


def _broken() -> AppError:
    return AppError("document.type_not_allowed", 415)


def read_orientation(tiff: bytes) -> int:
    order = {b"II": "<", b"MM": ">"}.get(tiff[:2])
    if order is None:
        return NORMAL
    try:
        start = struct.unpack_from(order + "I", tiff, 4)[0]
        count = struct.unpack_from(order + "H", tiff, start)[0]
        for index in range(count):
            place = start + 2 + index * ENTRY_BYTES
            tag, kind = struct.unpack_from(order + "HH", tiff, place)
            if tag == ORIENTATION_TAG and kind == SHORT:
                value = int(struct.unpack_from(order + "H", tiff, place + 8)[0])
                return value if value in ORIENTATIONS else NORMAL
    except struct.error:
        return NORMAL
    return NORMAL


def orientation_tiff(value: int) -> bytes:
    entry = struct.pack(">HHIHH", ORIENTATION_TAG, SHORT, 1, value, 0)
    return b"MM\x00\x2a" + struct.pack(">IH", 8, 1) + entry + struct.pack(">I", 0)


def _segment(marker: int, body: bytes) -> bytes:
    return bytes((0xFF, marker)) + struct.pack(">H", len(body) + 2) + body


def _scan_end(content: bytes, start: int) -> int:
    place = content.find(b"\xff", start)
    while 0 <= place < len(content) - 1:
        if content[place + 1 : place + 2] == b"\xff":
            place += 1
        elif content[place + 1] in STUFFED:
            place = content.find(b"\xff", place + 2)
        else:
            return place
    raise _broken()


def _jpeg_parts(content: bytes) -> Iterator[tuple[int, bytes, bytes]]:
    place = len(SOI)
    while True:
        while content[place : place + 2] == b"\xff\xff":
            place += 1
        if content[place : place + 1] != b"\xff" or place + 1 >= len(content):
            raise _broken()
        marker = content[place + 1]
        if marker == EOI[1]:
            return
        place += 2
        if marker in STANDALONE:
            continue
        if place + 2 > len(content):
            raise _broken()
        size = struct.unpack_from(">H", content, place)[0]
        body = content[place + 2 : place + size]
        if size < len(EOI) or len(body) != size - 2:
            raise _broken()
        place += size
        scan = b""
        if marker == SOS:
            end = _scan_end(content, place)
            scan = content[place:end]
            place = end
        yield marker, body, scan


def _is_metadata(marker: int, body: bytes) -> bool:
    if marker == APP0:
        return not body.startswith(b"JFIF\x00")
    if marker == APP14:
        return not body.startswith(b"Adobe")
    return APP0 < marker <= LAST_APP or marker == COMMENT


def _clean_jpeg(content: bytes) -> bytes:
    kept: list[bytes] = []
    orientation = NORMAL
    scans = 0
    for marker, body, scan in _jpeg_parts(content):
        if marker == APP1 and body.startswith(EXIF) and orientation == NORMAL:
            orientation = read_orientation(body[len(EXIF) :])
        if not _is_metadata(marker, body):
            kept.append(_segment(marker, body) + scan)
            scans += marker == SOS
    if not scans:
        raise _broken()
    if orientation != NORMAL:
        kept.insert(0, _segment(APP1, EXIF + orientation_tiff(orientation)))
    return SOI + b"".join(kept) + EOI


def _chunk(kind: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))


def _png_chunks(content: bytes) -> Iterator[tuple[bytes, bytes]]:
    place = len(PNG_SIGNATURE)
    while place + PNG_FRAME_BYTES <= len(content):
        size, kind = struct.unpack_from(">I4s", content, place)
        body = content[place + 8 : place + 8 + size]
        if len(body) != size:
            break
        yield kind, body
        if kind == b"IEND":
            return
        place += size + PNG_FRAME_BYTES
    raise _broken()


def _clean_png(content: bytes) -> bytes:
    kept: list[bytes] = []
    orientation = NORMAL
    for kind, body in _png_chunks(content):
        if kind == b"eXIf":
            orientation = read_orientation(body)
        elif kind in PNG_KEPT:
            kept.append(_chunk(kind, body))
    if orientation != NORMAL:
        kept.insert(1, _chunk(b"eXIf", orientation_tiff(orientation)))
    return PNG_SIGNATURE + b"".join(kept)


def clean_photo(content: bytes) -> tuple[bytes, str]:
    if content.startswith(SOI):
        return _clean_jpeg(content), ".jpg"
    if content.startswith(PNG_SIGNATURE):
        return _clean_png(content), ".png"
    raise _broken()
