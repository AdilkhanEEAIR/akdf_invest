import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminFundProfileView } from "./admin-fund-profile-view";

const fetchMock = vi.fn<typeof fetch>();
const saved: unknown[] = [];

const item = (id: string, title: string) => ({ id, title, body: `${title} текст` });
const profile = {
  id: "p1",
  code: "default",
  name: "Профиль по умолчанию",
  version: 3,
  updated_at: "2026-12-13T09:00:00Z",
  config: {
    currency: "USD",
    decision_deadline_months: 2,
    deadline_warning_days: 10,
    required_document_kinds: ["business_plan"],
    comparison_tolerance_percent: 5,
    portfolio_signal_threshold_percent: 20,
    parameters: {
      max_fund_share_percent: 49,
      max_investment_term_months: 84,
      min_investment_amount: 200_000,
      priority_sector_codes: ["energy"],
    },
    rules: [
      {
        code: "R-003",
        kind: "ratio_max_percent",
        severity: "blocking",
        inputs: ["requested_amount", "total_project_cost"],
        parameter: "max_fund_share_percent",
        enabled: true,
      },
    ],
    review_route: [
      {
        code: "committee",
        names: { ru: "Комитет", ky: "Комитет", en: "Committee" },
        status: "committee",
        working_days: 5,
      },
    ],
    holidays: ["2027-03-08"],
    utc_offset_hours: 6,
  },
  rules_text: {
    ru: [item("share", "Доля фонда")],
    ky: [item("share", "Фонддун үлүшү")],
    en: [item("share", "Fund share")],
  },
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === "PUT" && typeof init.body === "string") {
      const body: unknown = JSON.parse(init.body);
      saved.push(body);
      return Promise.resolve(Response.json({ ...profile, version: 4 }));
    }
    if (urlOf(input).includes("/references/sectors")) {
      return Promise.resolve(
        Response.json({
          items: [
            {
              id: "s1",
              code: "energy",
              name_ru: "Энергетика",
              name_ky: "Энергетика",
              name_en: "Energy",
              is_active: true,
              is_priority: true,
            },
          ],
        }),
      );
    }
    return Promise.resolve(Response.json(profile));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  saved.length = 0;
  vi.unstubAllGlobals();
});

describe("AdminFundProfileView", () => {
  it("lowers the fund share limit and shows the new version", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <AdminFundProfileView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const limit = await screen.findByLabelText("Предел доли фонда, %");
    fireEvent.change(limit, { target: { value: "40" } });
    expect(screen.queryByLabelText("Наибольшая сумма инвестиции")).toBeNull();
    fireEvent.change(screen.getByLabelText("Наименьшая сумма инвестиции"), {
      target: { value: "250000" },
    });
    fireEvent.click(await screen.findByLabelText("Энергетика"));
    fireEvent.click(screen.getByLabelText("Правило R-003 включено"));
    fireEvent.change(screen.getByLabelText("Текст пункта share (ru)"), {
      target: { value: "Доля фонда не больше 40%." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить (текущая версия 3)" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Сохранить профиль фонда?" });
    expect(within(dialog).getByText("Предел доли фонда, %: 49 → 40")).toBeTruthy();
    expect(within(dialog).getByText("Наименьшая сумма инвестиции: 200 000 → 250 000")).toBeTruthy();
    expect(within(dialog).getByText("Убраны из приоритетных: Энергетика.")).toBeTruthy();
    expect(within(dialog).getByText("Правило R-003 выключено")).toBeTruthy();
    expect(within(dialog).getByText("Изменено пунктов текста условий: 1")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByText("Профиль сохранён, версия 4")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Сохранить (текущая версия 4)" })).toBeTruthy();
    const body = saved[0] as typeof profile;
    expect(body.version).toBe(3);
    expect(body.config.parameters).toEqual({
      max_fund_share_percent: 40,
      max_investment_term_months: 84,
      min_investment_amount: 250_000,
      priority_sector_codes: [],
    });
    expect(body.config.rules[0]?.enabled).toBe(false);
    expect(body.config.review_route).toEqual(profile.config.review_route);
    expect(body.config.holidays).toEqual(["2027-03-08"]);
    expect(body.config.utc_offset_hours).toBe(6);
    expect(body.rules_text.ru[0]?.body).toBe("Доля фонда не больше 40%.");
  });
});
