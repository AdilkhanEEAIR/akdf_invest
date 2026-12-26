import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationEditView } from "./application-edit-view";

const fetchMock = vi.fn<typeof fetch>();

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

const application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "documents",
  version: 6,
  organization_id: "o1",
  title: "Проект",
  sector_id: null,
  project_region_id: null,
  description: null,
  goals: null,
  new_jobs_count: null,
  planned_start_date: null,
  implementation_months: null,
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
  created_at: "2026-12-12T09:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

function item(code: string, name: string, requiredFor: string) {
  return {
    id: code,
    requirement: {
      code,
      group_code: "legal",
      name,
      hint: null,
      required_for: requiredFor,
      extensions: ["pdf"],
      kind: "other",
    },
    status: "requested",
    note: null,
    reviewed_at: null,
    versions: [],
  };
}

const checklist = {
  items: [
    item("business_plan", "Бизнес-план", "submission"),
    item("financial_model", "Финансовая модель", "submission"),
    item("charter", "Устав", "committee"),
  ],
  ready: { accepted: 0, required: 3 },
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.endsWith("/document-items")) {
      return Promise.resolve(Response.json(checklist));
    }
    return Promise.resolve(Response.json(application));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ApplicationEditView", () => {
  it("marks the documents that the fund requires", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <ApplicationEditView applicationId="a1" area="applicant" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const now = await screen.findByRole("region", { name: "Обязательно для подачи" });
    expect(within(now).getAllByRole("article").length).toBe(2);
    expect(within(now).getByLabelText("Выбрать файл: Бизнес-план")).toBeTruthy();
    const later = screen.getByRole("region", { name: "Понадобится к комитету" });
    expect(within(later).getByLabelText("Выбрать файл: Устав")).toBeTruthy();
    expect(screen.getByText("Шаг 4 из 5: Документы")).toBeTruthy();
    const files = screen.getByRole("region", { name: "Обязательные файлы" });
    expect(within(files).getByRole("status").textContent).toBe("Загружено 0 из 2 обязательных");
    expect(within(files).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 1, name: "Проект" })).toBeTruthy();
    expect(
      screen.getByText("Чтобы продолжить, загрузите «Бизнес-план» и «Финансовая модель»"),
    ).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Продолжить" }).disabled).toBe(
      true,
    );
  });
});
