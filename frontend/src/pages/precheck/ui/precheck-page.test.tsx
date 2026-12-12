import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrecheckPage } from "./precheck-page";

const fetchMock = vi.fn<typeof fetch>();

const sectors = {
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
};

const result = {
  overall: "not_eligible",
  results: [
    {
      code: "R-003",
      status: "fail",
      severity: "blocking",
      actual: 60,
      threshold: 49,
      unit: "percent",
      explanation: "Доля фонда 60% превышает предел 49% от стоимости проекта",
    },
  ],
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) =>
    Promise.resolve(Response.json(urlOf(input).endsWith("/references/sectors") ? sectors : result)),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("PrecheckPage", () => {
  it("hides the result until the form is sent, then shows it", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <PrecheckPage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText("Результат проверки")).toBeNull();

    await screen.findByRole("option", { name: "Энергетика" });
    fill("Отрасль проекта", "s1");
    fill("Общая стоимость проекта, USD", "1000000");
    fill("Запрашиваемая сумма, USD", "600000");
    fill("Срок инвестиции, месяцев", "60");
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));

    expect(await screen.findByText("Результат проверки")).toBeTruthy();
    expect(
      screen.getByText("Доля фонда 60% превышает предел 49% от стоимости проекта"),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Подать заявку" }).getAttribute("href")).toBe(
      "/ru/register",
    );
    const request = fetchMock.mock.calls.find(([input]) => urlOf(input).endsWith("/precheck"));
    const body = request?.[1]?.body;
    expect(typeof body === "string" ? JSON.parse(body) : null).toEqual({
      country_code: "KG",
      sector_id: "s1",
      financing_type: "equity",
      total_project_cost: 1_000_000,
      requested_amount: 600_000,
      investment_term_months: 60,
      has_prohibited_activity: false,
    });
  });

  it("shows field errors without calling the server", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <PrecheckPage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));

    await waitFor(() => {
      expect(screen.getAllByText("Заполните поле")).toHaveLength(1);
    });
    expect(screen.getAllByText("Введите целое число")).toHaveLength(3);
    expect(fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("/precheck"))).toBe(false);
  });
});
