import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application, Stages } from "@/entities/application";
import { StageActions } from "./stage-actions";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  title: null,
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
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
} satisfies Application;

const route = [
  { code: "screening", name: "Первичный отбор", status: "in_review", working_days: 5 },
  { code: "concept", name: "Концепция", status: "in_review", working_days: 10 },
  { code: "appraisal", name: "Экспертиза", status: "in_review", working_days: 20 },
  { code: "committee", name: "Комитет", status: "committee", working_days: 5 },
] satisfies Stages["route"];

function stagesAt(code: string): Stages {
  const position = route.findIndex((stage) => stage.code === code) + 1;
  return {
    route,
    items: [],
    current: {
      code,
      name: route[position - 1]?.name ?? "",
      position,
      total: route.length,
      due_at: "2026-12-20T17:59:59Z",
      is_overdue: false,
      is_paused: false,
    },
  };
}

function renderActions(stages: Stages) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(["applications", "stages", "a1"], stages);
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={client}>
        <StageActions application={application} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("StageActions", () => {
  it("offers no return from the first stage", () => {
    renderActions(stagesAt("screening"));

    expect(screen.getByRole("button", { name: "Перевести дальше" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Вернуть на прошлый этап" })).toBeNull();
  });

  it("stops moving forward on the last review stage", () => {
    renderActions(stagesAt("appraisal"));

    expect(screen.queryByRole("button", { name: "Перевести дальше" })).toBeNull();
    expect(screen.getByText(/последний этап рассмотрения/)).toBeTruthy();
  });

  it("asks for a reason before a return", async () => {
    fetchMock.mockResolvedValue(Response.json({ ...application, version: 5 }));
    renderActions(stagesAt("concept"));

    fireEvent.click(screen.getByRole("button", { name: "Вернуть на прошлый этап" }));
    const dialog = await screen.findByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Вернуть" });
    expect(confirm.hasAttribute("disabled")).toBe(true);

    fireEvent.change(within(dialog).getByLabelText("Причина возврата"), {
      target: { value: "Нужны договоры с поставщиками" },
    });
    fireEvent.click(confirm);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const body = init?.body;
    expect(typeof url === "string" ? url : "").toContain("/applications/a1/stages/return");
    expect(typeof body === "string" ? JSON.parse(body) : null).toEqual({
      version: 4,
      note: "Нужны договоры с поставщиками",
    });
  });

  it("suggests reloading after a version conflict", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { code: "application.version_conflict", message: "conflict", details: [] } },
        { status: 409 },
      ),
    );
    renderActions(stagesAt("screening"));

    fireEvent.click(screen.getByRole("button", { name: "Перевести дальше" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Перевести" }),
    );

    expect((await screen.findByRole("alert")).textContent).toContain("кто-то ещё");
    expect(screen.getByRole("button", { name: "Обновить данные" })).toBeTruthy();
  });
});
