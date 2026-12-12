import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationWizard } from "./application-wizard";

const fetchMock = vi.fn<typeof fetch>();

function application(overrides: Record<string, unknown> = {}) {
  return {
    id: "a1",
    number: null,
    status: "draft",
    current_step: "company",
    version: 1,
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
    created_at: "2026-12-12T10:00:00Z",
    updated_at: "2026-12-12T10:00:00Z",
    ...overrides,
  };
}

function lastPatch(): unknown {
  const call = fetchMock.mock.calls.findLast(([, init]) => init?.method === "PATCH");
  const body = call?.[1]?.body;
  return typeof body === "string" ? JSON.parse(body) : null;
}

function renderWizard() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ApplicationWizard
          applicationId="a1"
          companyStep={(onDone) => (
            <button type="button" onClick={onDone}>
              Компания сохранена
            </button>
          )}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ApplicationWizard", () => {
  it("moves to the project step after the company is saved and back again", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(application()))
      .mockResolvedValueOnce(Response.json(application({ current_step: "project", version: 2 })))
      .mockResolvedValueOnce(Response.json(application({ version: 3 })));
    renderWizard();

    expect(await screen.findByText("Шаг 1 из 4")).toBeTruthy();
    expect(screen.getByText("1. Компания").getAttribute("aria-current")).toBe("step");
    fireEvent.click(screen.getByRole("button", { name: "Компания сохранена" }));

    expect(await screen.findByText("Шаг 2 из 4")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 1, current_step: "project" });
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));

    expect(await screen.findByText("Шаг 1 из 4")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 2, current_step: "company" });
  });

  it("lets the user jump back to a passed step", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(application({ current_step: "finance", version: 4 })))
      .mockResolvedValueOnce(Response.json(application({ version: 5 })));
    renderWizard();

    fireEvent.click(await screen.findByRole("button", { name: "1. Компания" }));

    expect(await screen.findByText("Шаг 1 из 4")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "4. Проверка и отправка" })).toBeNull();
  });

  it("shows the server message when the step cannot be saved", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(application())).mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "application.version_conflict",
            message: "Заявку уже изменили в другом окне",
            details: [],
          },
        },
        { status: 409 },
      ),
    );
    renderWizard();

    fireEvent.click(await screen.findByRole("button", { name: "Компания сохранена" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Заявку уже изменили в другом окне",
    );
  });

  it("does not open a submitted application for editing", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(application({ status: "in_review" })));
    renderWizard();

    expect(await screen.findByText("Заявка уже подана")).toBeTruthy();
    expect(screen.queryByText("Шаг 1 из 4")).toBeNull();
  });
});
