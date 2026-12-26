import pytest

from app.modules.counterparties.names import is_company_name, name_key, same_person


def test_word_order_case_and_yo_do_not_matter() -> None:
    assert name_key("Семёнов  Пётр") == name_key("ПЕТР СЕМЕНОВ")
    assert name_key("ОсОО «Ала-Тоо Агро»") == name_key("Ала-Тоо агро")


@pytest.mark.parametrize(
    ("first", "second", "same"),
    [
        ("Исаков Бакыт", "Бакыт Исаков", True),
        ("Исаков Бакыт Асанович", "Исаков Бакыт", True),
        ("Исаков Бакыт", "Исакова Бакыт", False),
        ("Исаков", "Исаков Бакыт", False),
        ("Исаков Бакыт Асанович", "Исаков Бакыт Маратович", False),
    ],
)
def test_a_missing_middle_name_is_still_a_question(first: str, second: str, *, same: bool) -> None:
    assert same_person(name_key(first), name_key(second)) is same


def test_a_founder_can_be_a_company() -> None:
    assert is_company_name("ОсОО «Нарын Энерго»")
    assert not is_company_name("Осоева Айгуль")
