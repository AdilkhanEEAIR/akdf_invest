import struct
import zlib

WIDTH = 480
HEIGHT = 360
Color = tuple[int, int, int]
SKY: Color = (196, 212, 222)
GROUND: Color = (164, 150, 128)
WALL: Color = (222, 214, 200)
ROOF: Color = (130, 42, 58)
WINDOW: Color = (92, 110, 124)
HORIZON = 230
WALL_LEFT, WALL_RIGHT, WALL_TOP = 90, 390, 130
ROOF_TOP = 96
WINDOW_STEP, WINDOW_SIZE = 60, 34
WINDOW_TOP, WINDOW_BOTTOM = 160, 196


def _chunk(kind: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))


def _pixel(x: int, y: int, *, ready: bool) -> Color:
    if WALL_LEFT <= x < WALL_RIGHT and WALL_TOP <= y < HORIZON:
        inside = (x - WALL_LEFT) % WINDOW_STEP
        glazed = ready and WINDOW_TOP <= y < WINDOW_BOTTOM
        return WINDOW if glazed and inside >= WINDOW_STEP - WINDOW_SIZE else WALL
    if ready and WALL_LEFT - 12 <= x < WALL_RIGHT + 12 and ROOF_TOP <= y < WALL_TOP:
        return ROOF
    return SKY if y < HORIZON else GROUND


def site_picture(*, ready: bool) -> bytes:
    lines = (
        b"".join(bytes(_pixel(x, y, ready=ready)) for x in range(WIDTH)) for y in range(HEIGHT)
    )
    rows = b"".join(b"\x00" + line for line in lines)
    header = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0)
    parts = (_chunk(b"IHDR", header), _chunk(b"IDAT", zlib.compress(rows)), _chunk(b"IEND", b""))
    return b"\x89PNG\r\n\x1a\n" + b"".join(parts)
