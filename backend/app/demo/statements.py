from collections.abc import Callable
from datetime import date
from itertools import accumulate

from app.demo.pdf import build_table_pdf
from app.demo.xlsx import Cell, Sheet, build_xlsx

MONTHS = 12
NOTICE = "Вымышленные данные для показа. Настоящих компаний и операций здесь нет."
Entry = tuple[date, str, str, int]


def _months(before: date) -> list[date]:
    last = before.year * MONTHS + before.month - 2
    return [
        date(index // MONTHS, index % MONTHS + 1, 1) for index in range(last - MONTHS + 1, last + 1)
    ]


def _balances(entries: list[Entry], opening: int) -> list[int]:
    return list(accumulate((entry[3] for entry in entries), initial=opening))[1:]


def _period(months: list[date], before: date) -> str:
    end = before.replace(day=1)
    return f"{months[0]:%d.%m.%Y} - {date.fromordinal(end.toordinal() - 1):%d.%m.%Y}"


def steady_statement(before: date) -> bytes:
    months = _months(before)
    buyers = ("Buyer One LLC", "Fresh Market LLC", "Northern Shops LLC", "City Bakery LLC")
    incomes = (7_400, 5_900, 6_600, 5_150)
    entries: list[Entry] = []
    for number, month in enumerate(months):
        for day, buyer, amount in zip((4, 11, 18, 26), buyers, incomes, strict=True):
            seasonal = amount + 100 * (number % 5 - 2)
            entries.append((month.replace(day=day), buyer, "Payment for goods", seasonal))
        entries += [
            (month.replace(day=27), "Fruit Growers Coop", "Raw materials", -11_800),
            (month.replace(day=28), "Employees", "Salaries", -6_900),
        ]
    entries.sort(key=lambda entry: entry[0])
    balances = _balances(entries, 18_000)
    rows = [
        [
            f"{day:%d.%m.%Y}",
            party,
            purpose,
            f"{amount:,}.00" if amount > 0 else "",
            f"{-amount:,}.00" if amount < 0 else "",
            f"{balance:,}.00",
        ]
        for (day, party, purpose, amount), balance in zip(entries, balances, strict=True)
    ]
    return build_table_pdf(
        [
            "Account statement. Fictional data for the demo.",
            "Account currency: USD",
            f"Period: {_period(months, before)}",
            "Opening balance: 18,000.00",
            f"Closing balance: {balances[-1]:,}.00",
        ],
        [["Date", "Counterparty", "Purpose", "Credit", "Debit", "Balance"], *rows],
        [56, 118, 230, 330, 400, 470],
    )


def uneven_statement(before: date) -> bytes:
    months = _months(before)
    entries: list[Entry] = []
    for number, month in enumerate(months):
        if number not in {2, 3, 9}:
            entries.append(
                (month.replace(day=9), "ОсОО «Единственный Покупатель»", "Оплата энергии", 15_200)
            )
            entries.append(
                (month.replace(day=17), "ОсОО «Вымышленный Клиент»", "Оплата услуг", 5_900)
            )
        entries.append((month.replace(day=25), "Подрядчик", "Ремонт и обслуживание", -7_300))
    balances = _balances(entries, 64_000)
    rows: list[list[Cell]] = [
        [
            f"{day:%d.%m.%Y}",
            party,
            purpose,
            -amount if amount < 0 else None,
            amount if amount > 0 else None,
            balance,
        ]
        for (day, party, purpose, amount), balance in zip(entries, balances, strict=True)
    ]
    head: list[list[Cell]] = [
        [NOTICE],
        ["Валюта счёта", "USD"],
        ["Период", _period(months, before)],
        ["Входящий остаток", 64_000],
        ["Дата операции", "Контрагент", "Назначение платежа", "Дебет", "Кредит", "Остаток"],
    ]
    return build_xlsx([Sheet("Выписка", [*head, *rows, ["Исходящий остаток", balances[-1]]])])


def broken_statement(before: date) -> bytes:
    months = _months(before)
    entries: list[Entry] = []
    for number, month in enumerate(months):
        season = 2_400_000 if number % MONTHS in {0, 1, 2, 11} else 650_000
        entries += [
            (month.replace(day=6), "ОсОО «Оптовый Рынок»", "", season),
            (month.replace(day=15), "Магазин «Урожай»", "", season // 2),
            (month.replace(day=24), "Поставщик тары", "", -season),
        ]
    balances = _balances(entries, 1_150_000)
    rows: list[list[Cell]] = [
        [f"{day:%d.%m.%Y}", f"ПП-{number:03}", party, amount, balance]
        for number, ((day, party, _, amount), balance) in enumerate(
            zip(entries, balances, strict=True), start=1
        )
    ]
    del rows[len(rows) // 2]
    head: list[list[Cell]] = [
        [NOTICE],
        ["Валюта счёта", "сом"],
        ["Период", _period(months, before)],
        ["Остаток на начало", 1_150_000],
        [
            "Дата",
            "Номер документа",
            "Плательщик или получатель",
            "Сумма операции",
            "Остаток на счёте",
        ],
    ]
    return build_xlsx([Sheet("Счёт", [*head, *rows, ["Остаток на конец", balances[-1]]])])


Statement = Callable[[date], bytes]
STATEMENTS: dict[str, tuple[str, Statement]] = {
    "Переработка плодов и ягод": ("bank-statement.pdf", steady_statement),
    "Малая ГЭС": ("bank-statement.xlsx", uneven_statement),
    "Хранилище": ("bank-statement-kgs.xlsx", broken_statement),
}
