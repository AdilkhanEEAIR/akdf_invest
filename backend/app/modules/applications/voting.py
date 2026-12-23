from collections.abc import Collection, Mapping
from enum import StrEnum
from uuid import UUID


class VoteChoice(StrEnum):
    FOR = "for"
    AGAINST = "against"
    ABSTAIN = "abstain"
    RECUSED = "recused"


class RoundResult(StrEnum):
    APPROVED = "approved"
    REJECTED = "rejected"
    RETURNED = "returned"
    NO_QUORUM = "no_quorum"
    WITHDRAWN = "withdrawn"


def tally(
    members: Collection[UUID], votes: Mapping[UUID, VoteChoice], quorum: int
) -> RoundResult | None:
    choices = [votes[member] for member in members if member in votes]
    eligible = len(members) - choices.count(VoteChoice.RECUSED)
    if eligible < quorum:
        return RoundResult.NO_QUORUM
    cast = len(choices) - choices.count(VoteChoice.RECUSED)
    if cast < quorum:
        return None
    in_favour = choices.count(VoteChoice.FOR)
    if in_favour * 2 > eligible:
        return RoundResult.APPROVED
    if (in_favour + eligible - cast) * 2 <= eligible:
        return RoundResult.REJECTED
    return None
