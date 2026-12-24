import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationPipeline } from "./application-pipeline";

const fetchMock = vi.fn<typeof fetch>();
const now = new Date("2026-12-12T10:00:00Z");

function item(overrides: Record<string, unknown>) {
  return {
    id: "a1",
    number: "APP-000001",
    title: "Переработка плодов",
    status: "in_review",
    organization_name: "ОсОО «Ала-Тоо Агро»",
    sector_id: "s-agro",
    requested_amount: 400_000,
    assigned_analyst_id: null,
    assigned_analyst_name: null,
    rule_overall: "eligible",
    submitted_at: "2026-12-01T10:00:00Z",
    decision_due_at: "2027-02-01T10:00:00Z",
    created_at: "2026-12-01T09:00:00Z",
    ...overrides,
  };
}

function stage(code: string, name: string, position: number, extra: Record<string, unknown>) {
  return {
    code,
    name,
    position,
    total: 4,
    due_at: "2026-12-14T17:59:59Z",
    is_overdue: false,
    is_paused: false,
    ...extra,
  };
}

const pipeline = {
  columns: [
    { key: "new", title: "Новые", status: "submitted", stage_code: null, total: 0, items: [] },
    {
      key: "screening",
      title: "Первичный отбор",
      status: "in_review",
      stage_code: "screening",
      total: 2,
      items: [
        item({
          assigned_analyst_id: "u1",
          assigned_analyst_name: "Айбек Аналитик",
          current_stage: stage("screening", "Первичный отбор", 1, {}),
        }),
        item({
          id: "a2",
          number: "APP-000002",
          rule_overall: "not_eligible",
          status: "info_requested",
          current_stage: stage("screening", "Первичный отбор", 1, { is_paused: true }),
        }),
      ],
    },
    {
      key: "concept",
      title: "Концепция",
      status: "in_review",
      stage_code: "concept",
      total: 1,
      items: [
        item({
          id: "a3",
          number: "APP-000003",
          current_stage: stage("concept", "Концепция", 2, {
            due_at: "2026-12-10T17:59:59Z",
            is_overdue: true,
          }),
        }),
      ],
    },
    {
      key: "appraisal",
      title: "Экспертиза",
      status: "in_review",
      stage_code: "appraisal",
      total: 0,
      items: [],
    },
    {
      key: "committee",
      title: "Комитет",
      status: "committee",
      stage_code: "committee",
      total: 0,
      items: [],
    },
  ],
};

const sectors = {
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
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) =>
    Promise.resolve(
      Response.json(urlOf(input).includes("/references/sectors") ? sectors : pipeline),
    ),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function renderPipeline(mine = false, onShowAll = vi.fn()) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ApplicationPipeline mine={mine} now={now} onShowAll={onShowAll} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return onShowAll;
}

describe("ApplicationPipeline", () => {
  it("puts applications into stage columns and signs every deadline", async () => {
    renderPipeline();

    const screening = await screen.findByRole("region", { name: /Первичный отбор/ });
    expect(screen.getAllByRole("region").length).toBe(5);
    const cards = within(screening).getAllByRole("article");
    expect(cards).toHaveLength(2);
    const [first, second] = cards.map((card) => within(card));
    expect(first?.getByRole("link", { name: "Переработка плодов" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a1",
    );
    expect(first?.getByText("Этап до 14 дек.")).toBeTruthy();
    expect(first?.getByText("APP-000001")).toBeTruthy();
    expect(first?.getByText("АА")).toBeTruthy();
    expect(first?.getByText("Аналитик: Айбек Аналитик")).toBeTruthy();
    expect(second?.getByText("Ждём ответ")).toBeTruthy();
    expect(second?.getByText("Не проходит")).toBeTruthy();
    expect(second?.getByText("Свободна")).toBeTruthy();
    expect((await within(screening).findAllByText("Агропромышленный комплекс")).length).toBe(2);

    const concept = screen.getByRole("region", { name: /Концепция/ });
    expect(within(concept).getByText("Просрочен на 1 день")).toBeTruthy();
  });

  it("folds an empty column and opens the overdue one on a phone", async () => {
    renderPipeline();

    const committee = await screen.findByRole("region", { name: /Комитет/ });
    expect(committee.getAttribute("data-empty")).toBe("true");
    expect(within(committee).queryByRole("article")).toBeNull();
    const switcher = within(screen.getByRole("group", { name: "Колонки доски" }));
    expect(switcher.getAllByRole("button")).toHaveLength(5);
    expect(switcher.getByRole("button", { name: "Концепция 1" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(switcher.getByRole("button", { name: "Первичный отбор 2" }));
    expect(
      switcher.getByRole("button", { name: "Первичный отбор 2" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(switcher.getByRole("button", { name: "Концепция 1" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("asks for my applications only when the filter is on", async () => {
    renderPipeline(true);

    await screen.findByText("APP-000001");
    expect(
      fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("pipeline?mine=true")),
    ).toBe(true);
  });

  it("offers every application when I have none", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          columns: pipeline.columns.map((column) => ({ ...column, total: 0, items: [] })),
        }),
      ),
    );
    const onShowAll = renderPipeline(true);

    expect(await screen.findByText("У вас нет заявок")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Показать все" }));
    expect(onShowAll).toHaveBeenCalledOnce();
  });
});
