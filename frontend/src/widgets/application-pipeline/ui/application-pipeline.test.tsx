import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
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

const pipeline = {
  columns: [
    { status: "submitted", total: 0, items: [] },
    {
      status: "in_review",
      total: 1,
      items: [item({ assigned_analyst_id: "u1", assigned_analyst_name: "Айбек Аналитик" })],
    },
    {
      status: "info_requested",
      total: 1,
      items: [
        item({
          id: "a2",
          number: "APP-000002",
          rule_overall: "not_eligible",
          decision_due_at: "2026-12-10T10:00:00Z",
        }),
      ],
    },
    { status: "committee", total: 0, items: [] },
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

function renderPipeline(mine = false) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ApplicationPipeline mine={mine} now={now} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ApplicationPipeline", () => {
  it("puts applications into stage columns with timers and analysts", async () => {
    renderPipeline();

    const review = await screen.findByRole("region", { name: /На рассмотрении/ });
    expect(within(review).getByRole("link", { name: "APP-000001" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a1",
    );
    expect(within(review).getByText("Айбек Аналитик")).toBeTruthy();
    expect(within(review).getByText("Осталось 51 дн.")).toBeTruthy();
    expect(within(review).getByText("Проходит")).toBeTruthy();
    expect(await within(review).findByText("Агропромышленный комплекс")).toBeTruthy();

    const questions = screen.getByRole("region", { name: /Запрошены уточнения/ });
    expect(within(questions).getByText("Просрочено на 2 дн.")).toBeTruthy();
    expect(within(questions).getByText("Не назначен")).toBeTruthy();
    expect(within(questions).getByText("Не проходит")).toBeTruthy();

    expect(
      within(screen.getByRole("region", { name: /На комитете/ })).getByText("Заявок нет"),
    ).toBeTruthy();
  });

  it("asks for my applications only when the filter is on", async () => {
    renderPipeline(true);

    await screen.findByText("APP-000001");
    expect(
      fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("pipeline?mine=true")),
    ).toBe(true);
  });
});
