import math
import re
from collections import Counter
from collections.abc import Hashable, Mapping

WORD = re.compile(r"[^\W_]+")
STEM_LENGTH = 5
QUESTION_WEIGHT = 3.0
ANSWER_WEIGHT = 1.0
MIN_ANSWER_MATCHES = 2

RUSSIAN = (
    "а без бы был была были было быть в вам вас ваш во вот все всё вы где да для до его ее если "
    "есть еще же за и из или им их к как какая какие каких какой какого какую когда кому кто ли "
    "мне мой мочь может можно мы на надо наш не нет ни но нужен нужна нужно нужны о об он она они "
    "от по под подскажите пожалуйста при про с свой себя скажите сколько со так там то тоже "
    "только ту ты у уже что чтобы чем это этот эта эти я здравствуйте фонд фонда фонде фонду "
    "фондом"
)
KYRGYZ = (
    "бар болот болобу бул үчүн жана же эмне кандай канча качан ким кайда керек менен мен сиз биз "
    "да де эле эмес ошол фонддун фондго фонддо"
)
ENGLISH = (
    "a an and any are as at be by can could do does for from have how i if in is it many may me "
    "much my of on or our please should so tell that the there they this to us we what when where "
    "which who why will with you your fund funds akdf"
)
STOP_WORDS = frozenset(f"{RUSSIAN} {KYRGYZ} {ENGLISH} акфр".replace("ё", "е").split())


def stems(text: str) -> frozenset[str]:
    words = WORD.findall(text.casefold().replace("ё", "е"))
    return frozenset(
        word[:STEM_LENGTH] for word in words if len(word) > 1 and word not in STOP_WORDS
    )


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
