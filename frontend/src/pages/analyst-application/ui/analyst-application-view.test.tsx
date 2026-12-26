import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalystApplicationView } from "./analyst-application-view";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/applications/a1",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

const application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  assigned_analyst_id: null,
  company_snapshot: { legal_name: "ОсОО «Ала-Тоо Агро»", inn: "01234567890123" },
  title: "Переработка плодов",
  sector_id: null,
  project_region_id: null,
  description: "Цех по переработке плодов и ягод.",
  goals: "Экспорт продукции.",
  new_jobs_count: 40,
  planned_start_date: "2027-03-01",
  implementation_months: 24,
  prohibited_flags: null,
  financing_type: "equity",
  total_project_cost: 1_000_000,
  requested_amount: 400_000,
  own_contribution: 600_000,
  other_financing: 0,
  investment_term_months: 60,
  current_annual_revenue: 300_000,
  projected_annual_revenue: 900_000,
  projected_annual_net_profit: 150_000,
  payback_months: 48,
  exit_strategy: "founders_buyback",
  exit_strategy_note: null,
  submitted_at: "2026-12-01T10:00:00Z",
  decision_due_at: "2027-02-01T10:00:00Z",
  withdrawal_reason: null,
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

const evaluation = {
  overall: "eligible",
  fund_profile_version: 1,
  created_at: "2026-12-01T10:00:00Z",
  results: [
    {
      code: "R-003",
      status: "pass",
      severity: "blocking",
      actual: 40,
      threshold: 49,
      unit: "percent",
      explanation: "Доля фонда 40% не превышает предел 49%",
    },
  ],
};

const route = [
  { code: "screening", name: "Первичный отбор", status: "in_review", working_days: 5 },
  { code: "concept", name: "Концепция", status: "in_review", working_days: 10 },
  { code: "committee", name: "Комитет", status: "committee", working_days: 5 },
];

function stagesAt(code: string) {
  const position = route.findIndex((stage) => stage.code === code) + 1;
  return {
    route,
    items: [],
    current: {
      code,
      name: route[position - 1]?.name ?? "",
      position,
      total: route.length,
      due_at: "2099-12-20T17:59:59Z",
      is_overdue: false,
      is_paused: false,
    },
  };
}

const conclusion = {
  id: "k1",
  application_id: "a1",
  author_id: "u-me",
  recommendation: "approve",
  summary: "Проект устойчивый",
  strengths: null,
  risks: null,
  conditions: null,
  proposed_amount: null,
  proposed_share_percent: null,
  proposed_rationale: null,
  created_at: "2026-12-02T09:00:00Z",
  updated_at: "2026-12-02T09:00:00Z",
};

const opinion = {
  id: "o1",
  application_id: "a1",
  application_number: "APP-000001",
  application_title: "Переработка плодов",
  expertise: "legal",
  assigned_to_id: "e1",
  assigned_to_name: "Жаныл Юристова",
  requested_by_name: "Айбек Аналитиков",
  question: null,
  due_on: "2099-01-13",
  is_overdue: false,
  status: "requested",
  verdict: null,
  body: null,
  created_at: "2026-12-02T09:00:00Z",
  submitted_at: null,
  can_submit: true,
};

const noRelated = { same_company: [] as object[], similar: [] as object[] };

const noOpinions = { items: [] as object[], required: [] as string[], ready: true };

const card: {
  analyst: string | null;
  stage: string;
  accepted: number;
  conclusion: boolean;
  related: typeof noRelated;
  opinions: object;
} = {
  analyst: null,
  stage: "screening",
  accepted: 2,
  conclusion: false,
  related: noRelated,
  opinions: noOpinions,
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url.endsWith("/assign")) {
      return Promise.resolve(
        Response.json({ ...application, assigned_analyst_id: "u-me", version: 5 }),
      );
    }
    if (url.endsWith("/rule-evaluation")) {
      return Promise.resolve(
        Response.json(
          init?.method === "POST" ? { ...evaluation, overall: "not_eligible" } : evaluation,
        ),
      );
    }
    if (url.endsWith("/auth/me")) {
      return Promise.resolve(
        Response.json({
          user: {
            id: "u-me",
            email: "analyst@example.test",
            full_name: "Аналитик",
            role: "analyst",
            organization_id: null,
            locale: "ru",
            is_active: true,
          },
        }),
      );
    }
    if (url.endsWith("/comments")) {
      return Promise.resolve(
        Response.json(
          init?.method === "POST"
            ? {
                id: "c2",
                author_id: "u-me",
                author_name: "Аналитик",
                body: "Новый",
                created_at: "2026-12-02T10:00:00Z",
              }
            : {
                items: [
                  {
                    id: "c1",
                    author_id: "u-me",
                    author_name: "Аналитик",
                    body: "Проверить договоры",
                    created_at: "2026-12-02T09:00:00Z",
                  },
                ],
              },
        ),
      );
    }
    if (
      url.includes("/references/") ||
      url.endsWith("/history") ||
      url.endsWith("/info-requests") ||
      url.endsWith("/contacts") ||
      url.endsWith("/ai-analysis")
    ) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    if (url.endsWith("/expert-opinions")) {
      return Promise.resolve(Response.json(card.opinions));
    }
    if (url.endsWith("/document-items")) {
      return Promise.resolve(
        Response.json({ items: [], ready: { accepted: card.accepted, required: 5 } }),
      );
    }
    if (url.endsWith("/stages")) {
      return Promise.resolve(Response.json(stagesAt(card.stage)));
    }
    if (url.endsWith("/conclusion")) {
      return Promise.resolve(Response.json(card.conclusion ? conclusion : null));
    }
    if (url.endsWith("/related")) {
      return Promise.resolve(Response.json(card.related));
    }
    if (url.endsWith("/voting")) {
      return Promise.resolve(Response.json({ enabled: false, rounds: [] }));
    }
    if (url.endsWith("/risk-score")) {
      return Promise.resolve(
        Response.json(
          { error: { code: "resource.not_found", message: "not found", details: [] } },
          { status: 404 },
        ),
      );
    }
    if (url.endsWith("/applications/a1")) {
      return Promise.resolve(Response.json({ ...application, assigned_analyst_id: card.analyst }));
    }
    return Promise.resolve(Response.json(application));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  search = "";
  Object.assign(card, {
    analyst: null,
    stage: "screening",
    accepted: 2,
    conclusion: false,
    related: noRelated,
    opinions: noOpinions,
  });
  vi.unstubAllGlobals();
});

function renderView() {
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AnalystApplicationView applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function panel() {
  return within(await screen.findByRole("region", { name: "До комитета" }));
}

describe("AnalystApplicationView", () => {
  it("shows the header and the summary and keeps the tab in the address", async () => {
    renderView();

    expect(await screen.findByRole("heading", { name: "Переработка плодов" })).toBeTruthy();
    const crumbs = screen.getByRole("navigation", { name: "Путь к странице" });
    expect(within(crumbs).getByRole("link", { name: "Доска заявок" }).getAttribute("href")).toBe(
      "/ru/analyst/pipeline",
    );
    expect(within(crumbs).getByText("APP-000001").getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("ОсОО «Ала-Тоо Агро»")).toBeTruthy();
    expect(screen.getByText("Аналитик не назначен")).toBeTruthy();
    expect(screen.getByText("Цех по переработке плодов и ягод.")).toBeTruthy();
    expect(screen.getByText("40%")).toBeTruthy();
    const lines = within(screen.getByRole("list", { name: "Итог проверок" }));
    expect(
      (await lines.findByText("Проект подходит под условия фонда, выполнено 1 из 1"))
        .closest("a")
        ?.getAttribute("href"),
    ).toBe("/ru/analyst/applications/a1?tab=rules");
    expect(lines.getByText("Оценки риска пока нет")).toBeTruthy();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Резюме",
      "Анкета",
      "Документы 2/5",
      "ИИ-анализ",
      "Правила",
      "Риск",
      "Комментарии 1",
      "Контакты",
      "История",
    ]);

    fireEvent.click(screen.getByRole("tab", { name: "Правила" }));
    expect(replace).toHaveBeenCalledWith("/ru/analyst/applications/a1?tab=rules");
    fireEvent.change(screen.getByLabelText("Раздел карточки"), { target: { value: "risk" } });
    expect(replace).toHaveBeenLastCalledWith("/ru/analyst/applications/a1?tab=risk");
  });

  it("shows what the company applied for before and similar applications", async () => {
    const item = {
      number: "APP-000009",
      status: "rejected",
      organization_name: "ОсОО «Ала-Тоо Агро»",
      requested_amount: 250_000,
      approved_amount: null,
      submitted_at: "2026-10-12T08:00:00Z",
      decided_at: "2026-11-02T08:00:00Z",
      refusal_reasons: ["Рынок не доказан", "Риск команды"],
      same_region: true,
      amount_difference_percent: null,
    };
    card.related = {
      same_company: [{ ...item, id: "a9", title: "Линия розлива" }],
      similar: [
        {
          ...item,
          id: "a4",
          title: "Теплицы",
          status: "approved",
          organization_name: "ОсОО «Чуй Сад»",
          refusal_reasons: [],
          amount_difference_percent: 4,
        },
      ],
    };
    renderView();

    const lines = within(await screen.findByRole("list", { name: "Итог проверок" }));
    expect(
      (await lines.findByText("Раньше заявок: 1, из них отклонено: 1"))
        .closest("a")
        ?.getAttribute("href"),
    ).toBe("/ru/analyst/applications/a1#related");
    const earlier = within(screen.getByRole("list", { name: "Компания уже подавала" }));
    expect(earlier.getByRole("link", { name: "Линия розлива" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a9",
    );
    expect(earlier.getByText("Причины отказа: Рынок не доказан; Риск команды")).toBeTruthy();
    const similar = within(screen.getByRole("list", { name: "Похожие заявки" }));
    expect(similar.getByText("Та же отрасль и регион, сумма отличается на 4%")).toBeTruthy();
    expect(similar.getByText("APP-000009 · ОсОО «Чуй Сад»")).toBeTruthy();
  });

  it("keeps the block away when the company applies for the first time", async () => {
    renderView();

    expect(await screen.findByText("Подаёт заявку впервые")).toBeTruthy();
    expect(screen.queryByText("Похожие заявки")).toBeNull();
  });

  it("opens the tab from the address and reruns the check from the menu", async () => {
    search = "tab=rules";
    card.analyst = "u-me";
    renderView();

    expect(await screen.findByText("Проект подходит под условия фонда")).toBeTruthy();
    expect(screen.getByText("Доля фонда")).toBeTruthy();
    const more = screen.getByRole("button", { name: "Ещё" });
    fireEvent.keyDown(more, { key: "Enter" });
    expect(screen.queryByRole("menuitem", { name: "Вернуть на прошлый этап" })).toBeNull();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Перезапустить проверку" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Проверить" }),
    );

    expect(await screen.findByText("Проект не подходит под условия фонда")).toBeTruthy();
  });

  it("takes the application into work and then offers the next stage", async () => {
    renderView();

    fireEvent.click(await (await panel()).findByRole("button", { name: "Взять в работу" }));
    card.analyst = "u-me";

    await waitFor(() => {
      expect(screen.getByText("Назначена вам")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Взять в работу" })).toBeNull();
    expect(await (await panel()).findByRole("button", { name: "Перевести дальше" })).toBeTruthy();
    expect((await panel()).getByText("Этап «Первичный отбор» не последний")).toBeTruthy();
    expect((await panel()).getByText("Документы: ещё 3")).toBeTruthy();
    expect((await panel()).queryByRole("button", { name: "Передать на комитет" })).toBeNull();
  });

  it("names what is left on the last stage one step at a time", async () => {
    Object.assign(card, { analyst: "u-me", stage: "concept" });
    renderView();

    const accept = await (await panel()).findByRole("link", { name: "Принять документы" });
    expect(accept.getAttribute("href")).toBe("/ru/analyst/applications/a1?tab=documents");
    expect((await panel()).getByText("Последний этап рассмотрения")).toBeTruthy();
    expect((await panel()).queryByRole("button", { name: "Перевести дальше" })).toBeNull();
  });

  it("asks for the conclusion and then hands the application to the committee", async () => {
    Object.assign(card, { analyst: "u-me", stage: "concept", accepted: 5 });
    const { unmount } = renderView();

    const write = await (await panel()).findByRole("link", { name: "Написать заключение" });
    expect(write.getAttribute("href")).toBe("/ru/analyst/applications/a1#conclusion");
    unmount();

    card.conclusion = true;
    renderView();
    expect(
      await (await panel()).findByRole("button", { name: "Передать на комитет" }),
    ).toBeTruthy();
    expect((await panel()).getByText("Заключение готово")).toBeTruthy();
    expect((await panel()).getByText("Документы приняты: 5")).toBeTruthy();
  });

  it("waits for the expert opinions before the committee", async () => {
    card.analyst = "u-me";
    card.stage = "concept";
    card.accepted = 5;
    card.conclusion = true;
    card.opinions = { items: [opinion], required: ["legal"], ready: false };
    renderView();

    const committee = await panel();
    expect(
      (await committee.findByRole("link", { name: "К заключениям экспертов" })).getAttribute(
        "href",
      ),
    ).toBe("/ru/analyst/applications/a1#expert-opinions");
    expect(committee.queryByRole("button", { name: "Передать на комитет" })).toBeNull();
    const list = within(await screen.findByRole("list", { name: "Заключения экспертов" }));
    expect(list.getByText("ответ до 13 янв. 2099 г.")).toBeTruthy();

    fireEvent.click(list.getByRole("button", { name: "Отменить" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Отменить запрос",
      }),
    );
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            urlOf(input).endsWith("/expert-opinions/o1") && init?.method === "DELETE",
        ),
      ).toBe(true);
    });
  });

  it("shows internal comments and adds a new one", async () => {
    search = "tab=comments";
    card.analyst = "u-me";
    renderView();

    expect(await screen.findByText("Проверить договоры")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Внутренний комментарий, заявитель его не видит"), {
      target: { value: "Новый" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Добавить комментарий" }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) => urlOf(input).endsWith("/comments") && init?.method === "POST",
        ),
      ).toBe(true);
    });
    fireEvent.click(await (await panel()).findByRole("button", { name: "Запросить уточнение" }));
    expect(await screen.findByRole("dialog", { name: "Запросить уточнение" })).toBeTruthy();
  });
});
