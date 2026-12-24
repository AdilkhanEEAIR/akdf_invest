import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

const documents = {
  items: ["Бизнес-план", "Финансовая модель"].map((name, index) => ({
    id: `d${String(index)}`,
    requirement: {
      code: `c${String(index)}`,
      group_code: "business_plan",
      name,
      hint: null,
      required_for: "submission",
      extensions: ["pdf"],
      kind: "business_plan",
    },
    status: "requested",
    note: null,
    reviewed_at: null,
    versions: [],
  })),
  ready: { accepted: 0, required: 2 },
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
    if (url.endsWith("/document-items")) {
      return Promise.resolve(Response.json(documents));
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
          companyStep={({ onDone, renderActions }) =>
            renderActions(
              <button type="button" onClick={onDone}>
                Компания сохранена
              </button>,
            )
          }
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

    expect(await screen.findByText("Шаг 1 из 5: Компания")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Новая заявка" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Сохраняется автоматически");
    expect(document.querySelector("[aria-current=step]")?.textContent).toBe("1Компания");
    const needs = screen.getByRole("region", { name: "Что понадобится дальше" });
    expect(await within(needs).findByText("Бизнес-план и Финансовая модель")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Назад" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Компания сохранена" }));

    expect(await screen.findByText("Шаг 2 из 5: Проект")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 1, current_step: "project" });
    fireEvent.click(await screen.findByRole("button", { name: "Назад" }));

    expect(await screen.findByText("Шаг 1 из 5: Компания")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 2, current_step: "company" });
  });

  it("lets the user jump back to a passed step", async () => {
    serve(
      Response.json(application({ current_step: "finance", version: 4, title: "Теплицы" })),
      Response.json(application({ version: 5, title: "Теплицы" })),
    );
    renderWizard();

    expect(await screen.findByRole("heading", { level: 1, name: "Теплицы" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Подходит ли проект" })).toBeTruthy();
    const toggle = screen.getByRole("button", { name: "Шаг 3 из 5: Финансы" });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("button", { name: "Проверка и отправка" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Компания" }));

    expect(await screen.findByText("Шаг 1 из 5: Компания")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Шаг 1 из 5: Компания" }).getAttribute("aria-expanded"),
    ).toBe("false");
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

  it("offers to repeat a save that did not reach the server", async () => {
    serve(
      Response.json(application()),
      Response.json(
        { error: { code: "internal.error", message: "Сервис временно недоступен", details: [] } },
        { status: 503 },
      ),
      Response.json(application({ current_step: "project", version: 2 })),
    );
    renderWizard();

    fireEvent.click(await screen.findByRole("button", { name: "Компания сохранена" }));
    fireEvent.click(await screen.findByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Шаг 2 из 5: Проект")).toBeTruthy();
    expect(lastPatch()).toEqual({ version: 1, current_step: "project" });
    expect(screen.queryByRole("alert")).toBeNull();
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
    expect(screen.getByRole("heading", { level: 1, name: "Новая заявка" })).toBeTruthy();
    expect(screen.getByText("APP-000007")).toBeTruthy();
    expect(screen.queryByText(/Шаг 1 из 5/)).toBeNull();
  });
});
