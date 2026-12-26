from hashlib import sha256

from app.core import clock
from app.modules.integrations.ports import (
    AccountingFile,
    CompanyRecord,
    CompanyStatus,
    CreditRecord,
    PaymentOrder,
    SignatureMark,
)

LIQUIDATED_OF_TWELVE = 0
ABSENT_OF_TWELVE = 1
WORST_SCORE = 420
SCORE_RANGE = 400
OVERDUE_BELOW = 520
COLUMNS = "Дата;Дебет;Кредит;Сумма;Назначение"


def _seed(name: str, inn: str) -> int:
    return int.from_bytes(sha256(f"{name}:{inn}".encode()).digest()[:4])


class Simulated:
    simulated = True


class SimulatedRegistry(Simulated):
    def company(self, inn: str) -> CompanyRecord:
        kind = _seed("entity", inn) % 12
        if kind == LIQUIDATED_OF_TWELVE:
            return CompanyRecord(status=CompanyStatus.LIQUIDATION)
        if kind == ABSENT_OF_TWELVE:
            return CompanyRecord(status=CompanyStatus.NOT_FOUND)
        return CompanyRecord(status=CompanyStatus.ACTIVE)


class SimulatedBureau(Simulated):
    def history(self, inn: str) -> CreditRecord:
        score = WORST_SCORE + _seed("score", inn) % SCORE_RANGE
        return CreditRecord(
            score=score,
            active_loans=_seed("loans", inn) % 4,
            has_overdue=score < OVERDUE_BELOW,
        )


class SimulatedAccounting(Simulated):
    def payment_file(self, order: PaymentOrder) -> AccountingFile:
        purpose = f"Выплата {order.number}, ИНН {order.inn}"
        line = (
            f"{order.paid_on:%d.%m.%Y};Вложения в капитал;Расчётный счёт;{order.amount};{purpose}"
        )
        return AccountingFile(name=f"{order.number}.csv", content=f"{COLUMNS}\n{line}\n")


class SimulatedSignature(Simulated):
    def sign(self, document_sha256: str, signer: str) -> SignatureMark:
        return SignatureMark(
            document_sha256=document_sha256, signer=signer, signed_at=clock.utc_now()
        )
