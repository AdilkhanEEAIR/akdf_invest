import pytest

from app.core.i18n.translator import SUPPORTED_LOCALES, load_messages, negotiate_locale, translate


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, "ru"),
        ("", "ru"),
        ("en", "en"),
        ("ky-KG,ru;q=0.8", "ky"),
        ("fr;q=1, en;q=0.4, ru;q=0.6", "ru"),
        ("en;q=broken, ky", "ky"),
        ("de", "ru"),
    ],
)
def test_negotiate_locale(header: str | None, expected: str) -> None:
    assert negotiate_locale(header) == expected


def test_all_locales_have_the_same_keys() -> None:
    reference = set(load_messages("ru"))

    for locale in SUPPORTED_LOCALES:
        assert set(load_messages(locale)) == reference, locale


def test_unknown_key_falls_back_to_the_key() -> None:
    assert translate("errors.unknown.code", "en") == "errors.unknown.code"
