import math
from collections import Counter
from collections.abc import Sequence
from dataclasses import replace

from app.core.words import WORD, stems
from app.modules.documents.public import DocumentPage

PAGE_LIMIT = 12
PAGE_CHARS = 6_000
TOTAL_CHARS = 24_000
SATURATION = 1.2
LENGTH_SHARE = 0.75


def _score(
    wanted: frozenset[str], words: Counter[str], length_ratio: float, weights: dict[str, float]
) -> float:
    damping = SATURATION * (1 - LENGTH_SHARE + LENGTH_SHARE * length_ratio)
    return sum(
        weights[stem] * words[stem] * (SATURATION + 1) / (words[stem] + damping)
        for stem in sorted(wanted)
        if words[stem]
    )


def _page_words(text: str) -> Counter[str]:
    counted: Counter[str] = Counter()
    for word in WORD.findall(text):
        counted.update(stems(word))
    return counted


def best_pages(
    question: str, pages: Sequence[DocumentPage], limit: int = PAGE_LIMIT
) -> list[DocumentPage]:
    wanted = stems(question)
    indexed = [_page_words(page.text) for page in pages]
    lengths = [sum(words.values()) for words in indexed]
    average = max(1.0, sum(lengths) / max(1, len(lengths)))
    weights = {
        stem: math.log(1 + len(pages) / max(1, sum(stem in words for words in indexed)))
        for stem in wanted
    }
    scores = [
        _score(wanted, words, length / average, weights)
        for words, length in zip(indexed, lengths, strict=True)
    ]
    order = sorted(range(len(pages)), key=lambda index: (-scores[index], index))
    chosen: list[DocumentPage] = []
    left = TOTAL_CHARS
    for index in order[:limit]:
        page = replace(pages[index], text=pages[index].text[:PAGE_CHARS])
        if len(page.text) > left:
            break
        chosen.append(page)
        left -= len(page.text)
    return chosen
