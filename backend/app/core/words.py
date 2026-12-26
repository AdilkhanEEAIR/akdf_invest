import re

WORD = re.compile(r"[^\W_]+")
STEM_LENGTH = 5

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
