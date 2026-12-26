import re
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from itertools import pairwise
from uuid import UUID

from pydantic import BaseModel

from app.modules.ai.comparison import deviation_status
from app.modules.ai.prompts import statement_columns as prompt
from app.modules.ai.schemas import (
    BankStatementResult,
    MonthTurnover,
    Reconciliation,
    StatementColumns,
    StatementCurrency,
    StatementForm,
    StatementFormReason,
    StatementPeriod,
    TopPayer,
)
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask
from app.modules.documents.public import (
    OperationTable,
    as_amount,
    as_date,
    dates_in,
    without_dates,
)

MAX_TITLES = 30
TITLE_CHARS = 80
YEAR_MONTHS = 12
MAX_MONTHS = 120
MOST = 0.5
PERIOD_ENDS = 2
CENT = Decimal("0.01")
OPENING = re.compile(
    r"входящ\w* (?:остат|сальдо)|(?:остаток|сальдо) на начало|начальн\w* остат"
    r"|башталышындагы калдык|баштапкы калдык|opening balance",
    re.IGNORECASE,
)
CLOSING = re.compile(
    r"исходящ\w* (?:остат|сальдо)|(?:остаток|сальдо) на конец|конечн\w* остат"
    r"|аягындагы калдык|акыркы калдык|closing balance",
    re.IGNORECASE,
)
TRAILING_NUMBER = re.compile(r"-?\d[\d\s.,]*(?=\D*$)")
CURRENCIES: tuple[tuple[StatementCurrency, re.Pattern[str]], ...] = (
    ("USD", re.compile(r"\bUSD\b|доллар", re.IGNORECASE)),
    ("KGS", re.compile(r"\bKGS\b|\bсом\w{0,3}\b", re.IGNORECASE)),
    ("EUR", re.compile(r"\bEUR\b|\bевро\b", re.IGNORECASE)),
    ("RUB", re.compile(r"\bRUB\b|рубл", re.IGNORECASE)),
)


@dataclass(frozen=True)
class StatementInput:
    document_id: UUID
    application_id: UUID
    form_revenue: int | None
    tolerance_percent: float


@dataclass(frozen=True)
class Operation:
    day: date
    credit: Decimal
    debit: Decimal
    balance: Decimal | None
    party: str | None


class StatementRead(BaseModel):
    result: BankStatementResult
    provider: str | None
    model: str | None


def _value(row: Sequence[object], column: int | None) -> object:
    return None if column is None else row[column - 1]


def _known(columns: StatementColumns, table: OperationTable) -> bool:
    numbers = [number for number in columns.model_dump().values() if number is not None]
    if len(numbers) != len(set(numbers)) or any(n > len(table.titles) for n in numbers):
        return False
    if columns.date is None or (columns.credit or columns.amount) is None:
        return False
    dated = sum(1 for row in table.rows if as_date(_value(row, columns.date)))
    return dated >= len(table.rows) * MOST


def _operations(table: OperationTable, columns: StatementColumns) -> list[Operation]:
    found = []
    for row in table.rows:
        day = as_date(_value(row, columns.date))
        credit = as_amount(_value(row, columns.credit))
        debit = as_amount(_value(row, columns.debit))
        signed = (
            as_amount(_value(row, columns.amount)) if credit is None and debit is None else None
        )
        if day is None or (credit is None and debit is None and signed is None):
            continue
        if signed is not None:
            credit, debit = max(signed, Decimal()), max(-signed, Decimal())
        party = _value(row, columns.counterparty)
        found.append(
            Operation(
                day,
                abs(credit or Decimal()),
                abs(debit or Decimal()),
                as_amount(_value(row, columns.balance)),
                " ".join(party.split()) if isinstance(party, str) and party.strip() else None,
            )
        )
    return found


def _texts(table: OperationTable) -> list[str]:
    return [" ".join(str(value) for value in row) for row in table.notes]


def _labelled(table: OperationTable, label: re.Pattern[str]) -> Decimal | None:
    for row, text in zip(table.notes, _texts(table), strict=True):
        if not label.search(text):
            continue
        amounts = [amount for value in row if (amount := as_amount(value)) is not None]
        if amounts:
            return amounts[-1]
        tail = TRAILING_NUMBER.search(without_dates(text))
        if tail is not None:
            return as_amount(tail[0].strip())
    return None


def _currency(table: OperationTable) -> StatementCurrency | None:
    for text in [*_texts(table), " ".join(table.titles)]:
        for code, pattern in CURRENCIES:
            if pattern.search(text):
                return code
    return None


def _chained(operations: list[Operation]) -> list[Operation] | None:
    if any(item.balance is None for item in operations):
        return None
    for ordered in (operations, operations[::-1]):
        steps = pairwise(ordered)
        if all(
            abs((before.balance or 0) + after.credit - after.debit - (after.balance or 0)) <= CENT
            for before, after in steps
        ):
            return ordered
    return []


def _balances(
    table: OperationTable, operations: list[Operation], turnover: Decimal
) -> tuple[Decimal | None, Decimal | None, Reconciliation]:
    opening, closing = _labelled(table, OPENING), _labelled(table, CLOSING)
    chain = _chained(operations)
    if chain:
        first, last = chain[0], chain[-1]
        if opening is None and first.balance is not None:
            opening = first.balance - first.credit + first.debit
        closing = last.balance if closing is None else closing
    if opening is None or closing is None:
        return opening, closing, "mismatch" if chain == [] else "unknown"
    return opening, closing, "match" if abs(opening + turnover - closing) <= CENT else "mismatch"


def _period(table: OperationTable, operations: list[Operation]) -> tuple[date, date]:
    first = min(item.day for item in operations)
    last = max(item.day for item in operations)
    for text in _texts(table):
        ends = dates_in(text)
        if len(ends) == PERIOD_ENDS and min(ends) <= first and max(ends) >= last:
            return min(ends), max(ends)
    return first, last


def _month_keys(start: date, end: date) -> list[str]:
    first, last = start.year * 12 + start.month - 1, end.year * 12 + end.month - 1
    return [f"{index // 12}-{index % 12 + 1:02}" for index in range(first, last + 1)]


def _payers(operations: list[Operation], credit: Decimal) -> tuple[TopPayer | None, int]:
    sums: dict[str, Decimal] = defaultdict(Decimal)
    names: dict[str, str] = {}
    for item in operations:
        if item.party and item.credit:
            key = item.party.casefold()
            names.setdefault(key, item.party)
            sums[key] += item.credit
    if not sums or not credit:
        return None, len(sums)
    top = max(sums, key=lambda key: sums[key])
    share = round(float(sums[top] * 100 / credit), 1)
    return TopPayer(name=names[top], amount=float(sums[top]), share_percent=share), len(sums)


def _form(
    data: StatementInput, months: list[MonthTurnover], currency: StatementCurrency | None
) -> StatementForm:
    reason: StatementFormReason | None = None
    if data.form_revenue is None:
        reason = "no_form_value"
    elif currency != "USD":
        reason = "currency"
    elif len(months) < YEAR_MONTHS:
        reason = "short_period"
    form = None if data.form_revenue is None else float(data.form_revenue)
    if reason is not None:
        return StatementForm(
            form_value=form,
            statement_value=None,
            status="not_comparable",
            deviation_percent=None,
            reason=reason,
        )
    received = round(sum(item.credit for item in months[-YEAR_MONTHS:]), 2)
    status, deviation = deviation_status(form, received, data.tolerance_percent)
    return StatementForm(
        form_value=form,
        statement_value=received,
        status=status,
        deviation_percent=deviation,
        reason=None,
    )


def calculate(
    data: StatementInput, table: OperationTable, columns: StatementColumns
) -> BankStatementResult:
    operations = _operations(table, columns) if _known(columns, table) else []
    if not operations:
        return BankStatementResult(
            document_id=data.document_id,
            problem="columns_not_found",
            tolerance_percent=data.tolerance_percent,
        )
    start, end = _period(table, operations)
    keys = _month_keys(start, end)
    if len(keys) > MAX_MONTHS:
        return BankStatementResult(
            document_id=data.document_id,
            problem="period_too_long",
            tolerance_percent=data.tolerance_percent,
        )
    received: dict[str, Decimal] = defaultdict(Decimal)
    paid: dict[str, Decimal] = defaultdict(Decimal)
    for item in operations:
        key = f"{item.day:%Y-%m}"
        received[key] += item.credit
        paid[key] += item.debit
    months = [
        MonthTurnover(month=key, credit=float(received[key]), debit=float(paid[key]))
        for key in keys
    ]
    credit = sum(received.values(), Decimal())
    debit = sum(paid.values(), Decimal())
    opening, closing, reconciliation = _balances(table, operations, credit - debit)
    currency = _currency(table)
    top, payers = _payers(operations, credit)
    difference = (
        float(opening + credit - debit - closing)
        if reconciliation == "mismatch" and opening is not None and closing is not None
        else None
    )
    return BankStatementResult(
        document_id=data.document_id,
        currency=currency,
        period=StatementPeriod(start=start, end=end),
        operations=len(operations),
        months=months,
        credit=float(credit),
        debit=float(debit),
        opening=None if opening is None else float(opening),
        closing=None if closing is None else float(closing),
        reconciliation=reconciliation,
        difference=difference,
        empty_months=sum(1 for item in months if item.credit == 0),
        top_payer=top,
        payers=payers,
        other_tables=table.other_tables,
        form=_form(data, months, currency),
        tolerance_percent=data.tolerance_percent,
    )


def read_statement(
    gateway: LLMGateway,
    data: StatementInput,
    table: OperationTable | None,
    *,
    use_cache: bool = True,
) -> StatementRead:
    if table is None or len(table.titles) > MAX_TITLES:
        return StatementRead(
            result=BankStatementResult(
                document_id=data.document_id,
                problem="no_table",
                tolerance_percent=data.tolerance_percent,
            ),
            provider=None,
            model=None,
        )
    answer = gateway.complete(
        LLMRequest(
            task=LLMTask.STATEMENT_COLUMNS,
            prompt_version=prompt.PROMPT_VERSION,
            system=prompt.SYSTEM,
            user=prompt.build_user([title[:TITLE_CHARS] for title in table.titles]),
            max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
            application_id=data.application_id,
            use_cache=use_cache,
        ),
        StatementColumns,
    )
    return StatementRead(
        result=calculate(data, table, answer.data), provider=answer.provider, model=answer.model
    )
