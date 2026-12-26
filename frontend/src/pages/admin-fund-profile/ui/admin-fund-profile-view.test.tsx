import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminFundProfileView } from "./admin-fund-profile-view";

let search = "";
const replace = vi.fn((url: string) => {
  search = url.split("?")[1] ?? "";
});

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/admin/fund-profile",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

const fetchMock = vi.fn<typeof fetch>();
const saved: unknown[] = [];
let rejectSave = false;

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
    voting: { quorum: 3 },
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
      if (rejectSave) {
        return Promise.resolve(
          Response.json(
            {
              error: {
                code: "validation.failed",
                message: "Проверьте поля",
                details: [
                  {
                    field: "config.review_route.0.working_days",
                    code: "less_than_equal",
                    message: "Input should be less than or equal to 60",
                  },
                ],
              },
            },
            { status: 422 },
          ),
        );
      }
      return Promise.resolve(Response.json({ ...profile, ...(body as object), version: 4 }));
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
  rejectSave = false;
  search = "";
  replace.mockClear();
  vi.unstubAllGlobals();
});

function renderView() {
  const client = new QueryClient();
  const tree = () => (
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={client}>
        <AdminFundProfileView />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  const view = render(tree());
  const show = () => {
    view.rerender(tree());
  };
  const open = async (name: RegExp) => {
    fireEvent.click(await screen.findByRole("button", { name }));
    show();
  };
  return { open, show };
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
}

describe("AdminFundProfileView", () => {
  it("lowers the fund share limit and shows the new version", async () => {
    const { open } = renderView();

    expect(await screen.findByText(/^Версия 3\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Сохранить" })).toBeNull();
    await open(/^Правила/);
    expect(screen.getByText("Доля фонда")).toBeTruthy();
    const limit = screen.getByLabelText("Предел доли фонда, %");
    fireEvent.change(limit, { target: { value: "40" } });
    expect(screen.queryByLabelText("Наибольшая сумма инвестиции")).toBeNull();
    fireEvent.change(screen.getByLabelText("Наименьшая сумма инвестиции"), {
      target: { value: "250000" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Правило R-003 включено" }));
    await open(/^Отрасли/);
    fireEvent.click(await screen.findByLabelText("Энергетика"));
    await open(/^Тексты условий/);
    expect(screen.queryByLabelText("Текст пункта share (en)")).toBeNull();
    fireEvent.change(screen.getByLabelText("Текст пункта share (ru)"), {
      target: { value: "Доля фонда не больше 40%." },
    });
    expect(screen.getByRole("status").textContent).toBe("Изменено: 5 полей");
    expect(screen.getByRole("button", { name: /^Правила\s*есть изменения$/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Маршрут" })).toBeTruthy();
    save();
    const dialog = await screen.findByRole("alertdialog", { name: "Сохранить профиль фонда?" });
    expect(within(dialog).getByText("Предел доли фонда, %: 49 → 40")).toBeTruthy();
    expect(within(dialog).getByText("Наименьшая сумма инвестиции: 200 000 → 250 000")).toBeTruthy();
    expect(within(dialog).getByText("Убраны из приоритетных: Энергетика.")).toBeTruthy();
    expect(within(dialog).getByText("Правило R-003 выключено")).toBeTruthy();
    expect(within(dialog).getByText("Изменено пунктов текста условий: 1")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByText(/^Версия 4\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Сохранить" })).toBeNull();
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
    expect(body.config.voting).toEqual({ quorum: 3 });
    expect(body.rules_text.ru[0]?.body).toBe("Доля фонда не больше 40%.");
  });

  it("keeps one review stage and edits the route and holidays", async () => {
    const { open } = renderView();

    await open(/^Маршрут/);
    fireEvent.click(await screen.findByRole("button", { name: "Добавить этап" }));
    expect(screen.getByRole("button", { name: "Удалить этап 1" }).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.change(screen.getByLabelText("Название, русский", { selector: "#route-0-ru" }), {
      target: { value: "Отбор" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Добавить этап" }));
    expect(screen.getByRole("button", { name: "Удалить этап 1" }).hasAttribute("disabled")).toBe(
      false,
    );
    expect(
      screen.getByRole("button", { name: "Опустить этап 2 ниже" }).hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Удалить этап 2" }));
    expect(screen.getByRole("button", { name: "Удалить этап 1" }).hasAttribute("disabled")).toBe(
      true,
    );
    await open(/^Нерабочие дни/);
    expect(screen.getByText("март 2027 г.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Дата"), { target: { value: "2027-01-07" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить день" }));
    fireEvent.click(screen.getByRole("button", { name: /^Убрать 8 марта 2027/ }));
    save();
    const dialog = await screen.findByRole("alertdialog", { name: "Сохранить профиль фонда?" });
    expect(within(dialog).getByText(/Маршрут рассмотрения изменён: 2 этапа/)).toBeTruthy();
    expect(within(dialog).getByText("Нерабочие дни: добавлено 1, убрано 1.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    await screen.findByText(/^Версия 4\./);
    const body = saved[0] as typeof profile;
    expect(body.config.review_route.map((stage) => [stage.code, stage.status])).toEqual([
      ["stage_1", "in_review"],
      ["committee", "committee"],
    ]);
    expect(body.config.review_route[0]?.names.ru).toBe("Отбор");
    expect(body.config.holidays).toEqual(["2027-01-07"]);
  });

  it("turns voting off and names the change", async () => {
    search = "section=voting";
    renderView();

    const quorum = await screen.findByLabelText("Кворум, человек");
    expect(quorum.getAttribute("value")).toBe("3");
    fireEvent.click(screen.getByRole("switch", { name: "Решение принимают голосованием" }));
    expect(screen.queryByLabelText("Кворум, человек")).toBeNull();
    save();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Голосование выключено")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    await screen.findByText(/^Версия 4\./);
    expect((saved[0] as { config: { voting: unknown } }).config.voting).toBeNull();
  });

  it("requires the second step for a role", async () => {
    search = "section=access";
    renderView();

    fireEvent.click(await screen.findByRole("switch", { name: "Аналитик" }));
    save();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Второй шаг входа обязателен: Аналитик.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    await screen.findByText(/^Версия 4\./);
    expect((saved[0] as { config: { second_step_roles: unknown } }).config).toMatchObject({
      second_step_roles: ["analyst"],
    });
  });

  it("shows server errors next to the route fields", async () => {
    rejectSave = true;
    const { open, show } = renderView();

    await open(/^Маршрут/);
    fireEvent.click(await screen.findByRole("button", { name: "Добавить этап" }));
    await open(/^Условия/);
    expect(screen.queryByRole("button", { name: "Добавить этап" })).toBeNull();
    save();
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Сохранить" }),
    );
    await waitFor(() => {
      expect(replace).toHaveBeenLastCalledWith("/ru/admin/fund-profile?section=route", {
        scroll: false,
      });
    });
    show();

    expect(await screen.findByText("Не больше 60 рабочих дней.")).toBeTruthy();
    expect(
      screen
        .getByLabelText("Срок, рабочих дней", { selector: "#route-0-days" })
        .getAttribute("aria-describedby"),
    ).toBe("route-0-days-error");
  });
});
