import pytest

from app.core.words import stems
from app.demo.articles import COST, DOCUMENTS, NOTARY
from app.modules.assistant.search import find

ARTICLES = {
    "notary": (NOTARY.ru.question, NOTARY.ru.answer),
    "cost": (COST.ru.question, COST.ru.answer),
    "documents": (DOCUMENTS.ru.question, DOCUMENTS.ru.answer),
}


def test_word_forms_share_a_stem_and_small_words_are_dropped() -> None:
    assert stems("Документы") == stems("документов") == {"докум"}
    assert stems("Можно ли в фонд?") == frozenset()
    assert stems("Отчёт") == stems("отчет")


@pytest.mark.parametrize(
    ("question", "first"),
    [
        ("надо идти к нотариусу с планом?", "notary"),
        ("это платно? сколько стоит подать", "cost"),
        ("список документов", "documents"),
        ("нужен ли устав и отчетность", "documents"),
    ],
)
def test_the_closest_article_comes_first(question: str, first: str) -> None:
    assert find(question, ARTICLES, 3)[0] == first


@pytest.mark.parametrize(
    "question", ["Какая завтра погода?", "Привет", "", "Какой максимальный срок инвестиции?"]
)
def test_other_questions_find_nothing(question: str) -> None:
    assert find(question, ARTICLES, 3) == []


def test_the_limit_is_kept() -> None:
    assert len(find("документы для заявки: план, устав, стоит", ARTICLES, 2)) == 2
