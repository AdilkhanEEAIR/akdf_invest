import pytest

from app.core.errors import AppError
from app.modules.portfolio.photos import clean_photo, orientation_tiff, read_orientation
from tests.photo_factory import PHONE, PLACE, SCAN, jpeg, png


def test_a_jpeg_loses_everything_but_its_turn() -> None:
    cleaned, extension = clean_photo(jpeg())

    assert extension == ".jpg"
    assert PLACE not in cleaned
    assert PHONE not in cleaned
    assert cleaned.count(SCAN) == 2
    assert cleaned.startswith(b"\xff\xd8\xff\xe1")
    assert cleaned.endswith(b"\xff\xd9")
    assert orientation_tiff(6) in cleaned
    assert clean_photo(cleaned)[0] == cleaned


def test_an_upright_jpeg_keeps_no_exif_at_all() -> None:
    assert b"Exif" not in clean_photo(jpeg(orientation=1))[0]


def test_a_png_loses_text_and_time() -> None:
    cleaned, extension = clean_photo(png())

    assert extension == ".png"
    assert not [part for part in (PLACE, PHONE, b"tEXt", b"tIME") if part in cleaned]
    assert orientation_tiff(6) in cleaned
    assert cleaned.index(b"eXIf") < cleaned.index(b"IDAT")


@pytest.mark.parametrize("cut", [3, 40, 200, -30])
def test_a_cut_photo_is_refused(cut: int) -> None:
    for whole in (jpeg(), png()):
        with pytest.raises(AppError):
            clean_photo(whole[:cut])


def test_a_strange_orientation_is_ignored() -> None:
    assert read_orientation(orientation_tiff(9)) == 1
    assert read_orientation(b"II\x2a\x00\xff\xff\xff\x7f") == 1
    assert read_orientation(b"") == 1
