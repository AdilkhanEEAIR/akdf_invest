import struct
import zlib

PLACE = b"GPS-42.8746-74.5698"
PHONE = b"Phone Model 15"
SCAN = b"\x12\xff\x00\x34\xff\xd0\x56"


def tiff(orientation: int = 6) -> bytes:
    entries = [
        struct.pack("<HHII", 0x0110, 2, len(PHONE), 60),
        struct.pack("<HHIHH", 0x0112, 3, 1, orientation, 0),
    ]
    head = b"II\x2a\x00" + struct.pack("<IH", 8, len(entries)) + b"".join(entries)
    return head.ljust(60, b"\x00") + PHONE + PLACE


def segment(marker: int, body: bytes) -> bytes:
    return bytes((0xFF, marker)) + struct.pack(">H", len(body) + 2) + body


def jpeg(orientation: int = 6) -> bytes:
    return b"".join(
        (
            b"\xff\xd8",
            segment(0xE0, b"JFIF\x00\x01\x02\x00\x00\x01\x00\x01\x00\x00"),
            segment(0xE1, b"Exif\x00\x00" + tiff(orientation)),
            segment(0xE1, b"http://ns.adobe.com/xap/1.0/\x00" + PLACE),
            segment(0xFE, PHONE),
            segment(0xDB, bytes(65)),
            segment(0xDA, b"\x01\x01\x00\x00\x3f\x00"),
            SCAN,
            segment(0xC4, bytes(20)),
            segment(0xDA, b"\x01\x01\x00\x00\x3f\x00"),
            SCAN,
            b"\xff\xd9",
            PLACE,
        )
    )


def chunk(kind: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))


def png(side: int = 8, color: bytes = b"\x82\x2a\x3a") -> bytes:
    rows = b"".join(b"\x00" + color * side for _ in range(side))
    return b"".join(
        (
            b"\x89PNG\r\n\x1a\n",
            chunk(b"IHDR", struct.pack(">IIBBBBB", side, side, 8, 2, 0, 0, 0)),
            chunk(b"tEXt", b"Comment\x00" + PLACE),
            chunk(b"eXIf", tiff()),
            chunk(b"tIME", b"\x07\xea\x0c\x1a\x00\x00\x00"),
            chunk(b"IDAT", zlib.compress(rows)),
            chunk(b"IEND", b""),
            PLACE,
        )
    )
