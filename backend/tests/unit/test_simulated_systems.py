from collections import Counter
from datetime import date

from app.modules.integrations.ports import CompanyStatus, PaymentOrder
from app.modules.integrations.registry import SYSTEMS
from app.modules.integrations.simulated import SimulatedBureau, SimulatedRegistry

INNS = [f"{number:014d}" for number in range(1, 400)]


def test_the_answer_depends_only_on_the_number() -> None:
    for inn in INNS[:20]:
        assert SimulatedRegistry().company(inn) == SYSTEMS.company_registry.company(inn)
        assert SimulatedBureau().history(inn) == SYSTEMS.credit_bureau.history(inn)


def test_every_kind_of_answer_can_be_shown() -> None:
    statuses = Counter(SYSTEMS.company_registry.company(inn).status for inn in INNS)
    history = [SYSTEMS.credit_bureau.history(inn) for inn in INNS]

    assert set(statuses) == {"active", "liquidation", "not_found"}
    assert statuses[CompanyStatus.ACTIVE] > len(INNS) / 2
    assert {row.has_overdue for row in history} == {True, False}
    assert all(300 <= row.score <= 850 for row in history)
    assert {row.active_loans for row in history} == {0, 1, 2, 3}


def test_the_accounting_file_carries_the_payment() -> None:
    order = PaymentOrder(number="T-1", inn=INNS[0], amount=250_000, paid_on=date(2026, 12, 27))

    made = SYSTEMS.accounting.payment_file(order)

    assert made.name == "T-1.csv"
    assert made.content.splitlines()[1].split(";")[:4] == [
        "27.12.2026",
        "Вложения в капитал",
        "Расчётный счёт",
        "250000",
    ]
