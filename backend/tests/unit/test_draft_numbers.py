import pytest
from pydantic import ValidationError

from app.modules.ai.draft_numbers import unsupported_numbers, written_numbers
from app.modules.ai.schemas import ConclusionDraft

SOURCE = written_numbers(
    "Total: 1 000 000 USD, requested 1 200 000 USD, share 40%, IRR 16.33%, loss -11.55%, "
    "payback 69.5 months, revenue 936 400 USD, rule R-009"
)


@pytest.mark.parametrize(
    "text",
    [
        "1 000 000 USD",
        "1\u00a0000\u00a0000 USD",
        "1,000,000 USD",
        "1 млн USD",
        "1,2 млн USD",
        "1 200 тыс. USD",
        "доля 40%, 40 % и 40 процентов",
        "доходность 16,3% или 16%",
        "минус 11,6%",
        "69,5 месяца, около 70 месяцев",
        "0,94 млн USD",
        "заявка APP-000777 и правило R-123",
        "двадцать пять процентов",
    ],
)
def test_numbers_from_the_data_are_accepted(text: str) -> None:
    assert unsupported_numbers(text, SOURCE) == []


@pytest.mark.parametrize(
    ("text", "unknown"),
    [
        ("снизится на 25%", ["25%"]),
        ("40 рабочих мест", ["40"]),
        ("16,4%", ["16,4%"]),
        ("1,25 млн USD и 1 250 000 USD", ["1,25 млн", "1 250 000"]),
        ("9 правил", ["9"]),
        ("25% и снова 25%", ["25%"]),
        ("до 2027 года", ["2027"]),
    ],
)
def test_other_numbers_are_reported_as_written(text: str, unknown: list[str]) -> None:
    assert unsupported_numbers(text, SOURCE) == unknown


@pytest.mark.parametrize("word", ["одобрить", "Отклонить", "отказать"])
def test_a_draft_that_advises_a_decision_is_not_valid(word: str) -> None:
    summary = "Проект строит завод, все условия фонда выполнены, модель проверена."
    ConclusionDraft(summary=summary, strengths=[], risks=["Отклонение 5%"], conditions=[])
    with pytest.raises(ValidationError):
        ConclusionDraft(
            summary=summary, strengths=[], risks=[f"Заявку можно {word}."], conditions=[]
        )
