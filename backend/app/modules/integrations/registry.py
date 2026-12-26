from dataclasses import dataclass
from hashlib import sha256
from typing import Protocol

from pydantic import BaseModel

from app.core import clock
from app.modules.integrations.ports import (
    Accounting,
    CompanyRegistry,
    CreditBureau,
    ExternalSystem,
    PaymentOrder,
    SignatureService,
)
from app.modules.integrations.simulated import (
    SimulatedAccounting,
    SimulatedBureau,
    SimulatedRegistry,
    SimulatedSignature,
)

SAMPLE_INN = "00000000000000"
SAMPLE_AMOUNT = 1000


class _Adapter(Protocol):
    @property
    def simulated(self) -> bool: ...


@dataclass(frozen=True)
class Systems:
    company_registry: CompanyRegistry
    credit_bureau: CreditBureau
    accounting: Accounting
    e_signature: SignatureService

    def is_simulated(self, system: ExternalSystem) -> bool:
        adapters: dict[ExternalSystem, _Adapter] = {
            ExternalSystem.COMPANY_REGISTRY: self.company_registry,
            ExternalSystem.CREDIT_BUREAU: self.credit_bureau,
            ExternalSystem.ACCOUNTING: self.accounting,
            ExternalSystem.E_SIGNATURE: self.e_signature,
        }
        return adapters[system].simulated

    def check(self, system: ExternalSystem) -> BaseModel:
        match system:
            case ExternalSystem.COMPANY_REGISTRY:
                return self.company_registry.company(SAMPLE_INN)
            case ExternalSystem.CREDIT_BUREAU:
                return self.credit_bureau.history(SAMPLE_INN)
            case ExternalSystem.ACCOUNTING:
                return self.accounting.payment_file(
                    PaymentOrder(
                        number="CHECK-1",
                        inn=SAMPLE_INN,
                        amount=SAMPLE_AMOUNT,
                        paid_on=clock.utc_now().date(),
                    )
                )
            case ExternalSystem.E_SIGNATURE:
                return self.e_signature.sign(sha256(b"check").hexdigest(), "Проверка связи")


SYSTEMS = Systems(
    company_registry=SimulatedRegistry(),
    credit_bureau=SimulatedBureau(),
    accounting=SimulatedAccounting(),
    e_signature=SimulatedSignature(),
)
