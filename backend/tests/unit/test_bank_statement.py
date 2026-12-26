from decimal import Decimal
from uuid import UUID, uuid4

import pytest

from app.demo.pdf import build_scan_pdf, build_table_pdf
from app.demo.xlsx import Cell, Sheet, build_xlsx
from app.modules.ai.bank_statement import StatementInput, calculate
from app.modules.ai.schemas import BankStatementResult, StatementColumns
from app.modules.documents.tables import OperationTable, as_amount, as_date, read_operations

TITLES: list[Cell] = ["Дата", "Контрагент", "Поступление", "Списание", "Остаток"]
COLUMNS = StatementColumns(date=1, counterparty=2, credit=3, debit=4, amount=None, balance=5)
DOCUMENT = UUID(int=1)


def year_of_rows(skipped: int | None = None) -> list[list[Cell]]:
    balance = 1000.0
    rows: list[list[Cell]] = []
    for month in range(1, 13):
        if month != skipped:
            balance += 10_000
            payer = "ОсОО «Покупатель»" if month % 2 else "ОсОО «Другой»"
            rows.append([f"05.{month:02}.2026", payer, "10 000,00", None, balance])
        balance -= 4000
        rows.append([f"20.{month:02}.2026", "Аренда", None, "4 000,00", balance])
    return rows


def statement(rows: list[list[Cell]], closing: float, currency: str = "USD") -> OperationTable:
    head: list[list[Cell]] = [
        ["Выписка по счёту, вымышленные данные"],
        ["Валюта счёта", currency],
        ["Период с 01.01.2026 по 31.12.2026"],
        ["Входящий остаток", "1 000,00"],
        TITLES,
    ]
    tail: list[list[Cell]] = [["Исходящий остаток", closing]]
    table = read_operations(
        build_xlsx([Sheet("Счёт", head + rows + tail)]),
        is_pdf=False,
    )
    assert table is not None
    return table


def counted(table: OperationTable, revenue: int | None = 120_000) -> BankStatementResult:
    data = StatementInput(DOCUMENT, uuid4(), revenue, 5.0)
    return calculate(data, table, COLUMNS)


@pytest.mark.parametrize(
    ("text", "amount"),
    [
        ("1 234 567,89", "1234567.89"),
        ("1,234.50", "1234.50"),
        ("(500.00)", "-500.00"),
        ("−12,5", "-12.5"),
        ("300-", "-300"),
        ("1.234.567", "1234567"),
        ("ПП № 15", None),
        ("05.01.2026", None),
        (True, None),
        (12.5, "12.5"),
    ],
)
def test_amounts_are_read_in_any_common_form(text: object, amount: str | None) -> None:
    assert as_amount(text) == (None if amount is None else Decimal(amount))


def test_dates_with_time_and_impossible_dates() -> None:
    assert str(as_date("05/01/2026 10:15")) == "2026-01-05"
    assert str(as_date("2026-01-05")) == "2026-01-05"
    assert as_date("31.02.2026") is None
    assert as_date("с 05.01.2026") is None


def test_turnover_balances_and_payers() -> None:
    result = counted(statement(year_of_rows(), 73_000))

    assert result.problem is None
    assert (result.credit, result.debit, result.operations) == (120_000, 48_000, 24)
    assert (result.opening, result.closing, result.reconciliation) == (1000, 73_000, "match")
    assert (len(result.months), result.empty_months, result.currency) == (12, 0, "USD")
    assert result.top_payer is not None
    assert (result.top_payer.share_percent, result.payers) == (50.0, 2)
    assert result.form is not None
    assert (result.form.status, result.form.statement_value) == ("match", 120_000)


def test_missing_month_wrong_balance_and_form_difference_are_visible() -> None:
    result = counted(statement(year_of_rows(skipped=3), 73_000), revenue=300_000)

    assert result.empty_months == 1
    assert result.months[2].credit == 0
    assert (result.reconciliation, result.difference) == ("mismatch", -10_000)
    assert result.form is not None
    assert (result.form.status, result.form.deviation_percent) == ("mismatch", -63.3)


@pytest.mark.parametrize(
    ("currency", "revenue", "rows", "reason"),
    [
        ("сом", 120_000, 24, "currency"),
        ("USD", None, 24, "no_form_value"),
        ("USD", 120_000, 24, None),
    ],
)
def test_form_is_compared_only_when_it_makes_sense(
    currency: str, revenue: int | None, rows: int, reason: str | None
) -> None:
    result = counted(statement(year_of_rows()[:rows], 73_000, currency), revenue)
    assert result.form is not None
    assert result.form.reason == reason


def test_short_period_is_not_compared_with_a_year() -> None:
    table = read_operations(
        build_xlsx([Sheet("Счёт", [["USD"], TITLES, *year_of_rows()[:8]])]), is_pdf=False
    )
    assert table is not None
    result = counted(table)
    assert result.form is not None
    assert (result.form.reason, len(result.months)) == ("short_period", 4)
    assert (result.opening, result.reconciliation) == (1000, "match")


def test_signed_amounts_and_newest_first() -> None:
    rows: list[list[Cell]] = [
        ["2026-02-10", "Shop", -300, 700],
        ["2026-01-10", "Client", 1000, 1000],
    ]
    titles: list[Cell] = ["Date", "Party", "Amount", "Balance"]
    table = read_operations(build_xlsx([Sheet("A", [titles, *rows])]), is_pdf=False)
    assert table is not None
    columns = StatementColumns(date=1, counterparty=2, credit=None, debit=None, amount=3, balance=4)
    result = calculate(StatementInput(DOCUMENT, uuid4(), 1, 5.0), table, columns)
    assert (result.credit, result.debit, result.reconciliation) == (1000, 300, "match")


def test_wrong_columns_are_rejected() -> None:
    table = statement(year_of_rows(), 73_000)
    data = StatementInput(DOCUMENT, uuid4(), 1, 5.0)
    for change in ({"date": 2}, {"date": None}, {"credit": 9}, {"credit": 4}, {"credit": None}):
        wrong = COLUMNS.model_copy(update=change)
        assert calculate(data, table, wrong).problem == "columns_not_found"


def test_pdf_table_keeps_its_columns_across_pages() -> None:
    rows = []
    balance = 0
    for number in range(80):
        credit = number % 3 != 0
        balance += 500 if credit else -100
        rows.append(
            [
                f"{number % 28 + 1:02}.{number // 28 + 1:02}.2026",
                "Buyer LLC" if credit else "Office rent",
                "500.00" if credit else "",
                "" if credit else "100.00",
                f"{balance:,}.00",
            ]
        )
    table = read_operations(
        build_table_pdf(
            ["Account currency: USD", "Opening balance: 0.00", f"Closing balance: {balance:,}.00"],
            [["Date", "Counterparty", "Credit", "Debit", "Balance"], *rows],
            [56, 130, 300, 380, 460],
        ),
        is_pdf=True,
    )
    assert table is not None
    result = counted(table)
    assert (result.operations, result.reconciliation) == (80, "match")
    assert (result.credit, result.debit) == (53 * 500, 27 * 100)
    assert result.top_payer is not None
    assert result.top_payer.name == "Buyer LLC"


def test_files_without_a_table() -> None:
    assert read_operations(build_scan_pdf(), is_pdf=True) is None
    assert read_operations(build_xlsx([Sheet("A", [["Нет", "таблицы"]])]), is_pdf=False) is None
