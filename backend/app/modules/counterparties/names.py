import re

WORD = re.compile(r"[^\W_]+(?:-[^\W_]+)*")
LEGAL_FORMS = frozenset(
    {"осоо", "ооо", "оао", "зао", "ао", "ип", "чп", "кх", "жчк", "аак", "жаак", "ltd", "llc", "jsc"}
)
FEWEST_WORDS = 2


def words(name: str) -> list[str]:
    return WORD.findall(name.casefold().replace("ё", "е"))


def is_company_name(name: str) -> bool:
    return not LEGAL_FORMS.isdisjoint(words(name))


def name_key(name: str) -> str:
    found = words(name)
    meaningful = [word for word in found if word not in LEGAL_FORMS]
    return " ".join(sorted(meaningful or found))


def same_person(first: str, second: str) -> bool:
    if first == second:
        return True
    left, right = set(first.split()), set(second.split())
    return min(len(left), len(right)) >= FEWEST_WORDS and (left <= right or right <= left)
