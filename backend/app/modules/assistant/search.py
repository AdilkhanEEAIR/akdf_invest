import math
from collections import Counter
from collections.abc import Hashable, Mapping

from app.core.words import stems

QUESTION_WEIGHT = 3.0
ANSWER_WEIGHT = 1.0
MIN_ANSWER_MATCHES = 2


def find[Key: Hashable](
    query: str, documents: Mapping[Key, tuple[str, str]], limit: int
) -> list[Key]:
    wanted = stems(query)
    indexed = {
        key: (stems(question), stems(answer)) for key, (question, answer) in documents.items()
    }
    known_in = Counter(stem for question, answer in indexed.values() for stem in question | answer)
    scores: dict[Key, float] = {}
    for key, (question, answer) in indexed.items():
        in_question = wanted & question
        in_answer = (wanted & answer) - in_question
        if not in_question and len(in_answer) < MIN_ANSWER_MATCHES:
            continue
        scores[key] = sum(
            weight * math.log(1 + len(indexed) / known_in[stem])
            for weight, found in ((QUESTION_WEIGHT, in_question), (ANSWER_WEIGHT, in_answer))
            for stem in sorted(found)
        )
    return sorted(scores, key=lambda key: -scores[key])[:limit]
