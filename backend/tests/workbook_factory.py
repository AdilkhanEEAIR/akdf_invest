import io
import re
import zipfile
from collections.abc import Callable
from functools import cache

from openpyxl import Workbook

EXTERNAL_LINK = '<externalLink xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>'


def workbook_bytes(fill: Callable[[Workbook], None]) -> bytes:
    workbook = Workbook()
    fill(workbook)
    buffer = io.BytesIO()
    workbook.save(buffer)
    workbook.close()
    return buffer.getvalue()


def rows_workbook(*lines: list[object]) -> bytes:
    def fill(workbook: Workbook) -> None:
        sheet = workbook.active
        assert sheet is not None
        sheet.title = "Model"
        for line in lines:
            sheet.append(line)

    return workbook_bytes(fill)


def with_saved_values(content: bytes, saved: dict[str, str]) -> bytes:
    source = zipfile.ZipFile(io.BytesIO(content))
    buffer = io.BytesIO()
    with source, zipfile.ZipFile(buffer, "w") as target:
        for name in source.namelist():
            data = source.read(name).decode()
            if name == "xl/worksheets/sheet1.xml":
                for cell, value in saved.items():
                    kind = ' t="e"' if value.startswith("#") else ""
                    data = re.sub(
                        rf'<c r="{cell}"><f>(.*?)</f><v\s*/?>(</v>)?</c>',
                        rf'<c r="{cell}"{kind}><f>\1</f><v>{value}</v></c>',
                        data,
                    )
            target.writestr(name, data)
    return buffer.getvalue()


def with_part(content: bytes, name: str, data: str) -> bytes:
    buffer = io.BytesIO(content)
    with zipfile.ZipFile(buffer, "a") as archive:
        archive.writestr(name, data)
    return buffer.getvalue()


@cache
def healthy_model() -> bytes:
    content = rows_workbook(
        ["Indicator", 2027, 2028],
        ["Revenue", 100, 200],
        ["Costs", 60, 90],
        ["Net flow", "=B2-B3", "=C2-C3"],
    )
    return with_saved_values(content, {"B4": "40", "C4": "110"})
