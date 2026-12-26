import messages from "@messages/ru.json";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { BankStatementResult } from "@/entities/ai-analysis";
import { BankStatementView } from "./bank-statement-view";

const result: BankStatementResult = {
  problem: null,
  currency: "USD",
  months: [
    { month: "2026-01", credit: 9000, debit: 2500 },
    { month: "2026-02", credit: 0, debit: 1000 },
  ],
  credit: 9000,
  debit: 3500,
  closing: 5000,
  reconciliation: "mismatch",
  difference: 500,
  empty_months: 1,
  top_payer: { name: "ОсОО «Покупатель»", share_percent: 72.4 },
  other_tables: 0,
  form: {
    form_value: 300000,
    statement_value: 190000,
    status: "mismatch",
    deviation_percent: -36.7,
    reason: null,
  },
};

function show(change: Partial<BankStatementResult> = {}) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <BankStatementView result={{ ...result, ...change }} />
    </NextIntlClientProvider>,
  );
}

describe("BankStatementView", () => {
  it("answers in words and marks what needs a question", () => {
    show();
    expect(screen.getByText(/За 2 месяца поступило.*Без поступлений прошёл 1 месяц/)).toBeTruthy();
    expect(screen.getByText("Больше половины поступлений")).toBeTruthy();
    expect(screen.getByText("Не сходится с оборотами")).toBeTruthy();
    expect(screen.getByText("Отклонение -36,7%")).toBeTruthy();
    const table = screen.getByRole("table", { hidden: true });
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(3);
  });

  it("explains why the form is not compared", () => {
    show({
      currency: "KGS",
      form: {
        form_value: 300000,
        statement_value: null,
        status: "not_comparable",
        deviation_percent: null,
        reason: "currency",
      },
    });
    expect(screen.getByText("Счёт не в долларах, с формой не сравнивается.")).toBeTruthy();
    expect(screen.queryByText(/Отклонение/)).toBeNull();
  });

  it("says what to do when the file has no table", () => {
    show({ problem: "no_table" });
    expect(screen.getByText(/не нашлась таблица с операциями/)).toBeTruthy();
    expect(screen.queryByRole("table", { hidden: true })).toBeNull();
  });
});
