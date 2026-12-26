from datetime import date, datetime
from enum import StrEnum
from typing import Protocol

from pydantic import BaseModel


class ExternalSystem(StrEnum):
    COMPANY_REGISTRY = "company_registry"
    CREDIT_BUREAU = "credit_bureau"
    ACCOUNTING = "accounting"
    E_SIGNATURE = "e_signature"


class ExternalSystemError(Exception):
    pass


class CompanyStatus(StrEnum):
    ACTIVE = "active"
    LIQUIDATION = "liquidation"
    NOT_FOUND = "not_found"


class CompanyRecord(BaseModel):
    status: CompanyStatus


class CreditRecord(BaseModel):
    score: int
    active_loans: int
    has_overdue: bool


class PaymentOrder(BaseModel):
    number: str
    inn: str
    amount: int
    paid_on: date


class AccountingFile(BaseModel):
    name: str
    content: str


class SignatureMark(BaseModel):
    document_sha256: str
    signer: str
    signed_at: datetime


class CompanyRegistry(Protocol):
    @property
    def simulated(self) -> bool: ...

    def company(self, inn: str) -> CompanyRecord: ...


class CreditBureau(Protocol):
    @property
    def simulated(self) -> bool: ...

    def history(self, inn: str) -> CreditRecord: ...


class Accounting(Protocol):
    @property
    def simulated(self) -> bool: ...

    def payment_file(self, order: PaymentOrder) -> AccountingFile: ...


class SignatureService(Protocol):
    @property
    def simulated(self) -> bool: ...

    def sign(self, document_sha256: str, signer: str) -> SignatureMark: ...
