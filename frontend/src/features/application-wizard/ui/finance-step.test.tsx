import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/entities/application";
import { FinanceStep } from "./finance-step";

const fetchMock = vi.fn<typeof fetch>();
const autosave = vi.fn();

const application: Application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "finance",
  version: 4,
  organization_id: "o1",
  title: "Переработка плодов",
  sector_id: "s1",
  project_region_id: "r1",
  description: null,
  goals: null,
  new_jobs_count: 40,
  planned_start_date: "2027-03-01",
  implementation_months: 24,
  prohibited_flags: null,
  financing_type: null,
  total_project_cost: null,
  requested_amount: null,
  own_contribution: null,
  other_financing: 0,
  investment_term_months: null,
  current_annual_revenue: null,
  projected_annual_revenue: null,
  projected_annual_net_profit: null,
  payback_months: null,
  exit_strategy: null,
  exit_strategy_note: null,
  submitted_at: null,
  decision_due_at: null,
  withdrawal_reason: null,
  created_at: "2026-12-12T10:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

function renderStep(onSubmit = vi.fn(() => Promise.resolve(application))) {
  const saver = { save: onSubmit, autosave, registerPending: vi.fn(), isPending: false };
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <FinanceStep application={application} saver={saver} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return onSubmit;
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(
    Response.json({
      name: "Default",
      currency: "USD",
      decision_deadline_months: 2,
      parameters: {
        allowed_financing_types: ["equity"],
        max_fund_share_percent: 49,
        max_investment_term_months: 84,
        min_investment_amount: 200_000,
        max_investment_amount: 20_000_000,
        min_own_contribution_percent: 51,
      },
      conditions: [],
    }),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  autosave.mockReset();
  vi.unstubAllGlobals();
});

describe("FinanceStep", () => {
  it("warns about a 55% share while typing", async () => {
    renderStep();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    fill("Общая стоимость проекта, USD", "1000000");
    fill("Запрашиваемая сумма, USD", "550000");

    const rules = within(await screen.findByRole("list", { name: "Условия фонда" }));
    expect(rules.getByText("55%")).toBeTruthy();
    expect(rules.getByText(/^нужно не больше 49%, уменьшите запрос на 60.000.\$$/)).toBeTruthy();
    expect(rules.getByText("фонд входит в капитал проекта")).toBeTruthy();
  });

  it("shows the limits of the profile and warns about a small own contribution", async () => {
    renderStep();

    expect(await screen.findByText(/^От 200.000 до 20.000.000$/)).toBeTruthy();
    expect(screen.getByText("Не меньше 51% стоимости проекта")).toBeTruthy();
    fill("Общая стоимость проекта, USD", "1000000");
    fill("Запрашиваемая сумма, USD", "150000");
    fill("Собственный вклад, USD", "500000");

    expect(
      await screen.findByText(/^нужно не меньше 200.000.\$, не хватает 50.000.\$$/),
    ).toBeTruthy();
    expect(screen.getByText(/^нужно 51%, не хватает 10.000.\$$/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Выполнено 2 из 4 условий");
    expect(
      screen.getByRole("link", { name: "Выполнено 2 из 4 условий" }).getAttribute("href"),
    ).toBe("#wizard-aside");
  });

  it("asks for the numbers before it checks anything and goes back on request", async () => {
    const onBack = vi.fn();
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <FinanceStep
            application={application}
            saver={{ save: vi.fn(), autosave, registerPending: vi.fn(), isPending: false }}
            onBack={onBack}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const panel = screen.getByRole("region", { name: "Подходит ли проект" });
    expect(within(panel).getByRole("status").textContent).toMatch(/^Введите суммы и срок/);
    expect(await within(panel).findByText("Форма финансирования")).toBeTruthy();
    expect(within(panel).getByRole("status").textContent).toBe("Выполнено 1 из 1 условия");
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("does not move on when the sources do not add up", async () => {
    const onSubmit = renderStep();

    fill("Общая стоимость проекта, USD", "1000000");
    fill("Запрашиваемая сумма, USD", "400000");
    fill("Собственный вклад, USD", "500000");
    fireEvent.click(screen.getByRole("button", { name: "Сохранить и продолжить" }));

    expect(
      await screen.findByText(
        "Запрошенная сумма, собственный вклад и другие источники в сумме должны равняться стоимости проекта",
      ),
    ).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("saves the finances and asks for the review step", async () => {
    const onSubmit = renderStep();

    fill("Общая стоимость проекта, USD", "1000000");
    fill("Запрашиваемая сумма, USD", "400000");
    fill("Собственный вклад, USD", "600000");
    fill("Срок инвестиции, месяцев", "60");
    fill("Выручка за последний год, USD", "300000");
    fill("Плановая годовая выручка, USD", "900000");
    fill("Плановая годовая чистая прибыль, USD", "150000");
    fill("Срок окупаемости, месяцев", "48");
    fill("Способ выхода фонда", "strategic_sale");
    fireEvent.click(screen.getByRole("button", { name: "Сохранить и продолжить" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          current_step: "documents",
          financing_type: "equity",
          other_financing: 0,
          exit_strategy: "strategic_sale",
          exit_strategy_note: null,
        }),
      );
    });
  });
});
