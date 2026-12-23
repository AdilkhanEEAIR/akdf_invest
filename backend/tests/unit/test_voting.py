from uuid import uuid4

import pytest

from app.modules.applications.voting import RoundResult, VoteChoice, tally


@pytest.mark.parametrize(
    ("in_favour", "against", "abstained", "recused", "silent", "expected"),
    [
        (3, 0, 0, 0, 2, RoundResult.APPROVED),
        (2, 1, 0, 0, 2, None),
        (2, 1, 2, 0, 0, RoundResult.REJECTED),
        (2, 1, 0, 2, 0, RoundResult.APPROVED),
        (0, 3, 0, 0, 2, RoundResult.REJECTED),
        (1, 0, 0, 3, 1, RoundResult.NO_QUORUM),
        (0, 0, 0, 0, 5, None),
        (2, 0, 0, 0, 3, None),
        (1, 1, 1, 2, 0, RoundResult.REJECTED),
    ],
)
def test_tally_follows_the_published_examples(
    in_favour: int,
    against: int,
    abstained: int,
    recused: int,
    silent: int,
    expected: RoundResult | None,
) -> None:
    choices = (
        [VoteChoice.FOR] * in_favour
        + [VoteChoice.AGAINST] * against
        + [VoteChoice.ABSTAIN] * abstained
        + [VoteChoice.RECUSED] * recused
    )
    members = [uuid4() for _ in range(len(choices) + silent)]

    assert tally(members, dict(zip(members, choices, strict=False)), 3) == expected


def test_a_full_vote_always_ends_the_round() -> None:
    members = [uuid4() for _ in range(5)]
    for number in range(len(VoteChoice) ** 5):
        choices = []
        rest = number
        for _ in members:
            rest, index = divmod(rest, len(VoteChoice))
            choices.append(list(VoteChoice)[index])
        assert tally(members, dict(zip(members, choices, strict=True)), 3) is not None
