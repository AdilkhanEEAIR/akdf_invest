import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Voting, VotingRound } from "@/entities/voting";
import { BoardApplicationView } from "./board-application-view";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ push }),
  usePathname: () => "/ru/board/applications/a1",
}));

const fetchMock = vi.fn<typeof fetch>();
let status = "committee";
let voting: Voting = { enabled: false, rounds: [] };
const posted: { url: string; body: unknown }[] = [];

const application = () => ({
  id: "a1",
  number: "APP-000004",
  status,
  current_step: "review",
  version: 9,
  organization_id: "o1",
  assigned_analyst_id: "u2",
  company_snapshot: { legal_name: "ОсОО «Иссык-Куль Тур»" },
  title: "Гостевой комплекс",
  sector_id: null,
  project_region_id: null,
  description: "Комплекс на 40 номеров.",
  goals: "Туристы круглый год.",
  new_jobs_count: 30,
  planned_start_date: "2027-04-01",
  implementation_months: 18,
  prohibited_flags: null,
  financing_type: "equity",
  total_project_cost: 1_000_000,
  requested_amount: 450_000,
  own_contribution: 550_000,
  other_financing: 0,
  investment_term_months: 60,
  current_annual_revenue: 0,
  projected_annual_revenue: 700_000,
  projected_annual_net_profit: 120_000,
  payback_months: 60,
  exit_strategy: "strategic_sale",
  exit_strategy_note: null,
  submitted_at: "2026-11-20T10:00:00Z",
  decision_due_at: "2027-01-20T10:00:00Z",
  withdrawal_reason: null,
  created_at: "2026-11-20T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
});

const decision = {
  application_id: "a1",
  decided_by_id: "u3",
  outcome: "approved",
  rationale: "Проект соответствует стратегии фонда.",
  approved_amount: 450_000,
  approved_share_percent: 45,
  conditions: null,
  created_at: "2026-12-12T10:00:00Z",
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

let opinions: object[] = [];

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (init?.method === "POST" && !url.endsWith("/decision")) {
      posted.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
      return Promise.resolve(
        Response.json(url.endsWith("/return") ? { id: "a1", status: "in_review" } : voted()),
      );
    }
    if (url.endsWith("/expert-opinions")) {
      return Promise.resolve(Response.json({ items: opinions, required: [], ready: true }));
    }
    if (url.endsWith("/voting")) {
      return Promise.resolve(Response.json(voting));
    }
    if (url.endsWith("/references/rejection-reasons")) {
      return Promise.resolve(
        Response.json({
          items: [
            { code: "weak_market", name: "Слабое обоснование рынка" },
            { code: "other", name: "Другое" },
          ],
        }),
      );
    }
    if (url.endsWith("/decision")) {
      if (init?.method === "POST") {
        status = "approved";
        return Promise.resolve(Response.json(decision, { status: 201 }));
      }
      return Promise.resolve(Response.json(decision));
    }
    if (url.endsWith("/conclusion")) {
      return Promise.resolve(
        Response.json({
          application_id: "a1",
          author_id: "u2",
          recommendation: "approve",
          summary: "Хороший проект с понятным рынком сбыта и опытной командой управления.",
          strengths: "Опытная команда и договоры со сбытом.",
          risks: "Сезонность спроса.",
          conditions: null,
          proposed_amount: 450_000,
          proposed_share_percent: 45,
          proposed_rationale: "Проект соответствует стратегии фонда.",
          updated_at: "2026-12-01T10:00:00Z",
        }),
      );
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
    if (url.endsWith("/rule-evaluation") || url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(Response.json(application()));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  status = "committee";
  voting = { enabled: false, rounds: [] };
  opinions = [];
  posted.length = 0;
  push.mockReset();
  vi.unstubAllGlobals();
});

const members = ["Эркин Член правления", "Айжан Член правления", "Бакыт Член правления"].map(
  (name, index) => ({
    user_id: `m${String(index + 1)}`,
    full_name: name,
  }),
);

function round(extra: Partial<VotingRound> = {}): VotingRound {
  return {
    position: 1,
    opened_at: "2026-12-10T10:00:00Z",
    closed_at: null,
    result: null,
    quorum: 2,
    proposal: {
      amount: 450_000,
      share_percent: 45,
      conditions: null,
      rationale: "Проект создаёт рабочие места.",
    },
    members,
    voted: 1,
    can_vote: true,
    my_vote: null,
    votes: null,
    ...extra,
  };
}

function voted(): Voting {
  return {
    enabled: true,
    rounds: [
      round({
        voted: 2,
        can_vote: false,
        my_vote: "for",
        votes: [
          {
            voter_id: "m2",
            full_name: "Айжан Член правления",
            choice: "against",
            reason_code: "weak_market",
            comment: "Нет договоров",
            created_at: "2026-12-10T11:00:00Z",
          },
          {
            voter_id: "m1",
            full_name: "Эркин Член правления",
            choice: "for",
            reason_code: null,
            comment: null,
            created_at: "2026-12-10T12:00:00Z",
          },
        ],
      }),
    ],
  };
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <BoardApplicationView applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("BoardApplicationView", () => {
  it("approves with a rationale and replaces the form with the result", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <BoardApplicationView applicationId="a1" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      await screen.findByText("Аналитик рекомендует одобрить 450 000 $ за 45% в проекте"),
    ).toBeTruthy();
    const memo = within(screen.getByRole("region", { name: "Заключение аналитика" }));
    expect(memo.getByRole("heading", { name: "Доводы за" })).toBeTruthy();
    expect(memo.getByRole("heading", { name: "Риски" })).toBeTruthy();
    const grounds = within(screen.getByRole("region", { name: "Основания" }));
    expect(grounds.getByText("Правила фонда")).toBeTruthy();
    expect(grounds.getByText("Документы и протоколы")).toBeTruthy();
    expect(screen.getByText(/^ОсОО «Иссык-Куль Тур»/)).toBeTruthy();
    expect(await screen.findByText("45% (предел 49%)")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Обоснование"), {
      target: { value: "Проект соответствует стратегии фонда." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Принять решение" }));

    const dialog = await screen.findByRole("alertdialog", { name: "Одобрить: заявка APP-000004?" });
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Заявка одобрена")).toBeTruthy();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(call?.[1]?.body).toBe(
      JSON.stringify({
        outcome: "approved",
        rationale: "Проект соответствует стратегии фонда.",
        approved_amount: 450_000,
        approved_share_percent: 45,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Принять решение" })).toBeNull();
    });
    await waitFor(() => {
      expect(screen.queryByText(/Осталось/)).toBeNull();
    });
  });

  it("opens a negative expert opinion before the other grounds", async () => {
    const answered = {
      application_id: "a1",
      application_number: "APP-000001",
      application_title: "Переработка",
      assigned_to_id: "e1",
      assigned_to_name: "Тимур Риск-эксперт",
      requested_by_name: "Айбек",
      question: null,
      due_on: "2026-12-10",
      is_overdue: false,
      status: "submitted",
      created_at: "2026-12-02T09:00:00Z",
      submitted_at: "2026-12-05T09:00:00Z",
      can_submit: false,
    };
    opinions = [
      { ...answered, id: "o1", expertise: "risk", verdict: "negative", body: "Не окупается." },
      { ...answered, id: "o2", expertise: "legal", verdict: "positive", body: "Препятствий нет." },
    ];
    renderView();

    const list = await screen.findByRole("list", { name: "Заключения экспертов" });
    const ground = list.closest("details");
    expect(ground?.open).toBe(true);
    expect(screen.getByText("положительных 1, с замечаниями 0, отрицательных 1")).toBeTruthy();
    expect(within(list).getAllByRole("listitem")[0]?.textContent).toContain("Не окупается.");
  });

  it("hides other votes until mine and then shows who voted how", async () => {
    voting = { enabled: true, rounds: [round()] };
    renderView();

    const panel = await screen.findByRole("region", { name: "Ваш голос, круг 1" });
    expect(within(panel).getByText("Проголосовали 1 из 3, кворум 2")).toBeTruthy();
    expect(within(panel).queryByText("Айжан Член правления")).toBeNull();
    expect(screen.queryByRole("button", { name: "Принять решение" })).toBeNull();
    fireEvent.click(within(panel).getByLabelText("За"));
    fireEvent.click(within(panel).getByRole("button", { name: "Проголосовать" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Ваш голос: «За»?" });
    expect(within(dialog).getByText("Голос нельзя изменить после отправки.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Проголосовать" }));

    expect(await screen.findByText("Ваш голос принят. Ждём остальных.")).toBeTruthy();
    expect(screen.getByText("Айжан Член правления")).toBeTruthy();
    expect(await screen.findByText("Слабое обоснование рынка")).toBeTruthy();
    expect(posted).toEqual([
      {
        url: "/api/v1/applications/a1/votes",
        body: { choice: "for", reason_code: null, comment: null },
      },
    ]);
  });

  it("asks for a reason against and a comment for a recusal", async () => {
    voting = { enabled: true, rounds: [round()] };
    renderView();
    const panel = await screen.findByRole("region", { name: "Ваш голос, круг 1" });
    const send = within(panel).getByRole("button", { name: "Проголосовать" });

    fireEvent.click(send);
    expect(within(panel).getByText("Выберите вариант голоса.")).toBeTruthy();
    fireEvent.click(within(panel).getByLabelText("Против"));
    fireEvent.click(send);
    expect(within(panel).getByText("Выберите причину.")).toBeTruthy();
    fireEvent.click(within(panel).getByLabelText("Самоотвод"));
    fireEvent.click(send);
    expect(within(panel).getByText("Напишите комментарий.")).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(posted).toEqual([]);

    fireEvent.click(within(panel).getByLabelText("Против"));
    await within(panel).findByRole("option", { name: "Слабое обоснование рынка" });
    fireEvent.change(within(panel).getByLabelText("Причина"), { target: { value: "weak_market" } });
    fireEvent.click(send);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Проголосовать" }),
    );

    await waitFor(() => {
      expect(posted[0]?.body).toEqual({
        choice: "against",
        reason_code: "weak_market",
        comment: null,
      });
    });
  });

  it("shows closed rounds under the open one", async () => {
    voting = {
      enabled: true,
      rounds: [
        round({ position: 2, voted: 0 }),
        round({
          closed_at: "2026-12-11T10:00:00Z",
          result: "returned",
          can_vote: false,
          votes: [],
        }),
      ],
    };
    renderView();

    expect(await screen.findByRole("region", { name: "Ваш голос, круг 2" })).toBeTruthy();
    const closed = screen.getByRole("region", { name: "Итоги голосований" });
    expect(within(closed).getByText(/Круг 1: возвращено на доработку/)).toBeTruthy();
    expect(within(closed).getAllByText("Не голосовал").length).toBe(3);
  });

  it("returns the application with a reason and goes back to the queue", async () => {
    renderView();

    fireEvent.click(await screen.findByRole("button", { name: "Вернуть на доработку" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Вернуть заявку APP-000004 аналитику?",
    });
    const confirm = within(dialog).getByRole("button", { name: "Вернуть" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Что доработать"), {
      target: { value: "Уточните расчёт выручки по годам" },
    });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(push.mock.calls[0]?.[0]).toBe("/ru/board/queue");
    });
    expect(posted[0]?.body).toEqual({ reason: "Уточните расчёт выручки по годам" });
  });
});
