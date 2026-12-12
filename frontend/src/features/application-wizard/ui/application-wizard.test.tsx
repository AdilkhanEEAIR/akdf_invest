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

const references = {
  sectors: {
    items: [
      {
        id: "s-agro",
        code: "agro_industry",
        name_ru: "Агропромышленный комплекс",
        name_ky: "Агроөнөр жай комплекси",
        name_en: "Agro-industry",
        is_active: true,
        is_priority: true,
      },
    ],
  },
  regions: {
    items: [
      {
        id: "r-naryn",
        code: "naryn",
        name_ru: "Нарынская область",
        name_ky: "Нарын облусу",
        name_en: "Naryn Region",
        latitude: 41.43,
        longitude: 75.99,
        is_active: true,
      },
    ],
  },
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function serve(...applicationResponses: Response[]) {
  const queue = [...applicationResponses];
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.includes("/references/sectors")) {
      return Promise.resolve(Response.json(references.sectors));
    }
    if (url.includes("/references/regions")) {
      return Promise.resolve(Response.json(references.regions));
    }
    if (url.endsWith("/fund/conditions")) {
      return Promise.resolve(
        Response.json({
          name: "Default",
          currency: "USD",
          decision_deadline_months: 2,
          parameters: { max_fund_share_percent: 49 },
          conditions: [],
        }),
      );
    }
    const next = queue.shift();
    return next ? Promise.resolve(next) : Promise.reject(new Error(`unexpected ${url}`));
  });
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
          documentsStep={<p>Загрузчик документов</p>}
          renderRuleResults={(evaluation) => <p>Итог проверки: {evaluation.overall}</p>}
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
    serve(
      Response.json(application()),
      Response.json(application({ current_step: "project", version: 2 })),
      Response.json(application({ version: 3 })),
    );
    renderWizard();

    expect(await screen.findByText("Шаг 1 из 5")).toBeTruthy();
    expect(screen.getByText("1. Компания").getAttribute("aria-current")).toBe("step");
    fireEvent.click(screen.getByRole("button", { name: "Компания сохранена" }));

    expect(await screen.findByText("Шаг 2 из 5")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 1, current_step: "project" });
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));

    expect(await screen.findByText("Шаг 1 из 5")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 2, current_step: "company" });
  });

  it("lets the user jump back to a passed step", async () => {
    serve(
      Response.json(application({ current_step: "finance", version: 4 })),
      Response.json(application({ version: 5 })),
    );
    renderWizard();

    fireEvent.click(await screen.findByRole("button", { name: "1. Компания" }));

    expect(await screen.findByText("Шаг 1 из 5")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "5. Проверка и отправка" })).toBeNull();
  });

  it("offers to reload the page on a version conflict", async () => {
    serve(
      Response.json(application()),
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

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Заявку уже изменили в другом окне");
    expect(screen.getByRole("button", { name: "Обновить страницу" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Ошибка сохранения");
  });

  it("shows the number and the deadline of a submitted application", async () => {
    serve(
      Response.json(
        application({
          status: "in_review",
          number: "APP-000007",
          decision_due_at: "2027-02-12T10:00:00Z",
        }),
      ),
    );
    renderWizard();

    expect(await screen.findByText("Заявка APP-000007 подана")).toBeTruthy();
    expect(screen.getByText("Решение будет принято до 12 февраля 2027 г.")).toBeTruthy();
    expect(screen.queryByText("Шаг 1 из 5")).toBeNull();
  });
});
