import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioProjectView } from "./portfolio-project-view";

const fetchMock = vi.fn<typeof fetch>();

const garden = {
  id: "p1",
  application_id: "a1",
  application_number: "APP-000008",
  title: "Интенсивный сад",
  organization_name: "ОсОО «Чуй Сад»",
  sector_id: "s1",
  region_id: "r1",
  status: "active",
  invested_amount: 400000,
  fund_share_percent: 40,
  planned_jobs: 25,
  investment_date: "2026-10-01",
  planned_exit_date: "2031-10-01",
  exited_at: null,
  exit_note: null,
  overdue_obligations: 0,
  breached_obligations: 0,
  released_amount: 150000,
  overdue_reports: 0,
  signals: [
    {
      metric: "revenue",
      period: "2026-Q3",
      plan_value: 220000,
      fact_value: 140000,
      deviation_percent: -36.4,
    },
  ],
};

const sent: unknown[] = [];
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/portfolio/p1",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const initial = {
  ...garden,
  signal_threshold_percent: 20,
  metrics: [
    {
      period: "2026-Q3",
      metric: "revenue",
      plan_value: 220000,
      fact_value: 140000,
      updated_at: "2026-12-13T09:00:00Z",
    },
  ],
};

let detail: Omit<typeof initial, "status" | "exited_at" | "exit_note"> & {
  status: string;
  exited_at: string | null;
  exit_note: string | null;
} = initial;

const proof = {
  id: "o1",
  project_id: "p1",
  title: "Заключить договор залога",
  kind: "before_funding",
  period: null,
  due_on: null,
  status: "submitted",
  overdue: false,
  comment: "Подписан вчера",
  note: null,
  file: { id: "f1", filename: "zalog.pdf", mime_type: "application/pdf", size_bytes: 10 },
  submitted_on: "2026-12-20",
  closed_on: null,
  checked_by: null,
};
const obligations = [
  proof,
  { ...proof, id: "o2", title: "Сдать баланс", status: "open", overdue: true, file: null },
];

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (init?.method === "PUT" && typeof init.body === "string") {
      sent.push(JSON.parse(init.body));
      detail = {
        ...detail,
        signals: [],
        metrics: [{ ...detail.metrics[0], fact_value: 215000 }] as typeof detail.metrics,
      };
      return Promise.resolve(Response.json(detail));
    }
    if (url.endsWith("/obligations")) {
      return Promise.resolve(Response.json({ items: obligations }));
    }
    if (url.includes("/portfolio/obligations/") && typeof init?.body === "string") {
      sent.push(JSON.parse(init.body));
      return Promise.resolve(Response.json({ ...proof, status: "fulfilled" }));
    }
    if (init?.method === "POST" && typeof init.body === "string") {
      detail = {
        ...detail,
        ...(JSON.parse(init.body) as { exited_at: string; exit_note: string }),
        status: "exited",
      };
      return Promise.resolve(Response.json(detail));
    }
    if (url.includes("/portfolio/projects/")) {
      return Promise.resolve(Response.json(detail));
    }
    return Promise.resolve(Response.json({ items: [] }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  search = "";
  detail = initial;
  vi.unstubAllGlobals();
});

function renderProject(area: "analyst" | "board" = "analyst") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <PortfolioProjectView projectId="p1" area={area} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const plain = (element: Element | null) => (element?.textContent ?? "").replace(/\s/g, " ");

describe("PortfolioProjectView", () => {
  it("reads plan and fact first and links to the application", async () => {
    renderProject();

    expect(await screen.findByText("выручка в III кв. 2026 ниже плана на 36%")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Заявка APP-000008" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a1",
    );
    const row = screen.getByRole("rowheader", { name: "Выручка" }).closest("tr");
    expect(row?.getAttribute("data-behind")).toBe("true");
    expect(plain(row)).toContain("220 000 $");
    expect(plain(row)).toContain("140 000 $");
    expect(plain(row)).toContain("-36,4%");
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.queryByRole("button", { name: "Сохранить" })).toBeNull();
  });

  it("sends only the changed values and closes the fields", async () => {
    renderProject();

    fireEvent.click(await screen.findByRole("button", { name: "Внести данные" }));
    const save = screen.getByRole("button", { name: "Сохранить" });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("Выручка, факт, III кв. 2026"), {
      target: { value: "215000" },
    });
    expect(screen.getByLabelText<HTMLSelectElement>("Квартал").value).toBe("2026-Q4");
    fireEvent.change(screen.getByLabelText("Квартал"), { target: { value: "2027-Q1" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить квартал" }));
    fireEvent.change(screen.getByLabelText("Рабочие места, план, I кв. 2027"), {
      target: { value: "25" },
    });
    fireEvent.click(save);

    await waitFor(() => {
      expect(screen.queryByRole("spinbutton")).toBeNull();
    });
    expect(sent).toEqual([
      {
        items: [
          { period: "2026-Q3", metric: "revenue", plan_value: 220000, fact_value: 215000 },
          { period: "2027-Q1", metric: "jobs", plan_value: 25, fact_value: null },
        ],
      },
    ]);
    expect(screen.queryByText(/ниже плана на/)).toBeNull();
  });

  it("drops the entered values on cancel", async () => {
    renderProject();

    fireEvent.click(await screen.findByRole("button", { name: "Внести данные" }));
    fireEvent.change(screen.getByLabelText("Выручка, план, III кв. 2026"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Отменить" }));

    expect(plain(screen.getByRole("rowheader", { name: "Выручка" }).closest("tr"))).toContain(
      "220 000 $",
    );
    expect(sent).toEqual([]);
  });

  it("offers the investment quarter when there is no data", async () => {
    detail = { ...detail, signals: [], metrics: [] };
    renderProject();

    expect(await screen.findByText("Данных по кварталам нет")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Внести данные" }));
    expect(screen.getByLabelText("Выручка, план, IV кв. 2026")).toBeTruthy();
  });

  it("records the exit in a dialog", async () => {
    renderProject();
    const exits = () =>
      fetchMock.mock.calls.filter(
        ([input, init]) => init?.method === "POST" && urlOf(input).includes("/exit"),
      );

    fireEvent.keyDown(await screen.findByRole("button", { name: "Ещё" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Зафиксировать выход" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    const confirm = dialog.getByRole("button", { name: "Зафиксировать" });
    fireEvent.change(dialog.getByLabelText("Дата выхода"), { target: { value: "2026-06-01" } });
    fireEvent.change(dialog.getByLabelText("Комментарий"), {
      target: { value: "Выкуп доли основателем" },
    });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(dialog.getByLabelText("Дата выхода"), { target: { value: "2027-06-01" } });
    fireEvent.click(confirm);

    expect(await screen.findByText(/^Выход 1 июн/)).toBeTruthy();
    expect(exits().length).toBe(1);
    expect(screen.queryByRole("button", { name: "Ещё" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Внести данные" })).toBeNull();
  });

  it("records what happened with an obligation", async () => {
    search = "tab=obligations";
    renderProject();

    expect(await screen.findByText("Просрочено")).toBeTruthy();
    expect(screen.getByRole("link", { name: "zalog.pdf" }).getAttribute("href")).toBe(
      "/api/v1/portfolio/files/f1",
    );
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("radio", { name: "Нарушено" }));
    fireEvent.click(dialog.getByRole("button", { name: "Сохранить" }));
    expect(dialog.getByText("Напишите причину")).toBeTruthy();
    fireEvent.click(dialog.getByRole("radio", { name: "Выполнено" }));
    fireEvent.click(dialog.getByRole("button", { name: "Сохранить" }));
    await waitFor(() => {
      expect(sent).toEqual([{ action: "accept", note: null }]);
    });
  });

  it("shows the board the same project without actions", async () => {
    search = "tab=obligations";
    renderProject("board");

    expect(await screen.findByText("Сдать баланс")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Проверить" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ещё" })).toBeNull();
  });
});
