import io
import textwrap

PAGE_WIDTH = 595
PAGE_HEIGHT = 842
MARGIN = 56
BODY_SIZE = 10.5
LEADING = 14
WRAP_WIDTH = 92
TABLE_SIZE = 8
TOP = PAGE_HEIGHT - MARGIN
BOTTOM = MARGIN

Line = tuple[str, str, float]


def _escape(text: str) -> str:
    safe = text.encode("latin-1", "replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _layout(title: str, sections: list[tuple[str, list[str]]]) -> list[list[Line]]:
    lines: list[Line] = [("F2", title, 16), ("F1", "", BODY_SIZE)]
    for heading, paragraphs in sections:
        lines.append(("F2", heading, 12))
        for paragraph in paragraphs:
            lines.extend(("F1", part, BODY_SIZE) for part in textwrap.wrap(paragraph, WRAP_WIDTH))
            lines.append(("F1", "", BODY_SIZE))
    per_page = int((TOP - BOTTOM) / LEADING)
    return [lines[index : index + per_page] for index in range(0, len(lines), per_page)]


def _text_stream(lines: list[Line], page_number: int) -> bytes:
    commands = ["BT", f"{MARGIN} {TOP} Td", f"{LEADING} TL"]
    for font, text, size in lines:
        commands.append(f"/{font} {size} Tf ({_escape(text)}) Tj T*")
    commands.append("ET")
    commands.append(
        f"BT /F1 9 Tf {PAGE_WIDTH - MARGIN - 20} {BOTTOM - 24} Td ({page_number}) Tj ET"
    )
    return "\n".join(commands).encode("latin-1")


def _drawing_stream() -> bytes:
    return b"0.8 g 56 500 483 280 re f 0 g 56 300 483 150 re S"


def _assemble(streams: list[bytes]) -> bytes:
    objects: list[bytes] = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ]
    page_ids = []
    for stream in streams:
        objects.append(b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream))
        objects.append(
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] "
            b"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>"
            % (PAGE_WIDTH, PAGE_HEIGHT, len(objects))
        )
        page_ids.append(len(objects))
    kids = " ".join(f"{page_id} 0 R" for page_id in page_ids).encode()
    objects[1] = b"<< /Type /Pages /Kids [%s] /Count %d >>" % (kids, len(page_ids))
    output = io.BytesIO()
    output.write(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(output.tell())
        output.write(b"%d 0 obj\n%s\nendobj\n" % (number, body))
    xref = output.tell()
    output.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1))
    for offset in offsets:
        output.write(b"%010d 00000 n \n" % offset)
    output.write(
        b"trailer << /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    )
    return output.getvalue()


def build_pdf(title: str, sections: list[tuple[str, list[str]]]) -> bytes:
    pages = _layout(title, sections)
    return _assemble([_text_stream(lines, number) for number, lines in enumerate(pages, start=1)])


def _table_stream(notes: list[str], table: list[list[str]], columns: list[int]) -> bytes:
    commands = ["BT", f"1 0 0 1 {MARGIN} {TOP} Tm"]
    top = TOP
    for note in notes:
        commands.append(f"/F1 {TABLE_SIZE} Tf 1 0 0 1 {MARGIN} {top} Tm ({_escape(note)}) Tj")
        top -= LEADING
    for number, row in enumerate(table):
        font = "F2" if number == 0 else "F1"
        for left, text in zip(columns, row, strict=True):
            commands.append(f"/{font} {TABLE_SIZE} Tf 1 0 0 1 {left} {top} Tm ({_escape(text)}) Tj")
        top -= LEADING
    commands.append("ET")
    return "\n".join(commands).encode("latin-1")


def build_table_pdf(notes: list[str], table: list[list[str]], columns: list[int]) -> bytes:
    header, rows = table[0], table[1:]
    per_page = int((TOP - BOTTOM) / LEADING) - len(notes) - 1
    pages = [rows[index : index + per_page] for index in range(0, len(rows), per_page)]
    return _assemble(
        [
            _table_stream(notes if number == 0 else [], [header, *page], columns)
            for number, page in enumerate(pages)
        ]
    )


def build_scan_pdf(page_count: int = 2) -> bytes:
    return _assemble([_drawing_stream() for _ in range(page_count)])


def parse_source(text: str) -> tuple[str, list[tuple[str, list[str]]]]:
    title = ""
    sections: list[tuple[str, list[str]]] = []
    paragraph: list[str] = []

    def flush() -> None:
        if paragraph and sections:
            sections[-1][1].append(" ".join(paragraph))
        paragraph.clear()

    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("## "):
            flush()
            sections.append((line[3:], []))
        elif line.startswith("# "):
            title = line[2:]
        elif line:
            paragraph.append(line)
        else:
            flush()
    flush()
    return title, sections
