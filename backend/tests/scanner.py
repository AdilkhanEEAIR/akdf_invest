import socketserver
import struct
import threading
from collections.abc import Iterator
from contextlib import contextmanager

VIRUS_MARK = b"FAKE-VIRUS-FOR-TESTS"


class _Handler(socketserver.StreamRequestHandler):
    def handle(self) -> None:
        if self.rfile.read(10) != b"zINSTREAM\0":
            return
        content = b""
        while size := struct.unpack("!I", self.rfile.read(4))[0]:
            content += self.rfile.read(size)
        answer = b"Fake.Test.Virus FOUND" if VIRUS_MARK in content else b"OK"
        self.wfile.write(b"stream: " + answer + b"\0")


@contextmanager
def fake_scanner() -> Iterator[int]:
    with socketserver.ThreadingTCPServer(("127.0.0.1", 0), _Handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield int(server.server_address[1])
        finally:
            server.shutdown()


def closed_port() -> int:
    with socketserver.TCPServer(("127.0.0.1", 0), _Handler) as server:
        return int(server.server_address[1])
