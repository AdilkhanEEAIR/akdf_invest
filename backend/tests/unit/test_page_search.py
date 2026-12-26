from pathlib import Path
from uuid import uuid4

import pytest

from app.modules.ai.page_search import best_pages
from app.modules.documents.public import DocumentPage

SOURCES = Path(__file__).resolve().parents[2] / "demo" / "sources"


def pages(*texts: str) -> list[DocumentPage]:
    document = uuid4()
    return [
        DocumentPage(document, "plan.pdf", "business_plan", number, text)
        for number, text in enumerate(texts, start=1)
    ]


def test_the_page_with_the_words_of_the_question_comes_first() -> None:
    filler = [f"Раздел {number}. Общие сведения о проекте и компании." for number in range(9)]
    found = best_pages(
        "Какая мощность линии?", pages(*filler, "Линия мощностью 12 тонн в сутки.", *filler)
    )

    assert found[0].page == 10
    assert len(found) == 12


def test_a_rare_word_outweighs_a_long_page() -> None:
    long_page = "проект компания рынок линия " * 200
    found = best_pages("срок аренды линии", pages(long_page, "Аренда земли до 2040 года."))

    assert found[0].page == 2


def test_unknown_words_fall_back_to_the_first_pages() -> None:
    found = best_pages("What is the capacity?", pages("Один", "Два", "Три"), limit=2)

    assert [page.page for page in found] == [1, 2]
    assert best_pages("вопрос", []) == []


@pytest.mark.parametrize("source", sorted(SOURCES.glob("*.txt")), ids=lambda path: path.stem)
def test_demo_plans_have_an_answer_among_five_pages(source: Path) -> None:
    text = source.read_text(encoding="utf-8")
    parts = [part for part in text.split("\n\n") if part.strip()]
    found = best_pages("How many permanent jobs does the project create?", pages(*parts), limit=5)

    assert any("permanent jobs" in page.text for page in found)


def test_long_documents_are_cut_to_the_size_of_one_request() -> None:
    found = best_pages("линия", pages(*["линия " * 2_000 for _ in range(9)]))

    assert len(found) == 4
    assert {len(page.text) for page in found} == {6_000}
