import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { StaffAssignmentsPage } from "./staff-assignments-page";

const nav = vi.hoisted(() => ({ query: "", replace: vi.fn() }));

vi.mock("next/navigation", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSearchParams: () => new URLSearchParams(nav.query),
}));
vi.mock("@/shared/i18n", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => "/analyst/assignments",
}));

const work = {
  id: "w1",
  text: "Проверить аренду земли",
  due_on: "2026-12-20",
  status: "open",
  is_overdue: true,
  author_name: "Бакыт Председатель",
  assignee_name: "Айбек Аналитиков",
  instead_of: null,
  done_by_name: null,
  report: null,
  note: null,
  application: { id: "a1", title: "Теплица", number: "APP-000001" },
  created_at: "2026-12-10T10:00:00Z",
  done_at: null,
  closed_at: null,
  can_finish: true,
  can_judge: false,
  can_cancel: false,
};
const people = [
  { id: "u1", full_name: "Нурлан Осмонов", role: "analyst", substitute_name: "Асель Асанова" },
  { id: "u2", full_name: "Бакыт Председатель", role: "board", substitute_name: null },
];
const posts: { url: string; body: unknown }[] = [];
let items: object[] = [];
let shown: object = work;
let refusal: object | null = null;

beforeEach(() => {
  items = [work];
  shown = work;
  refusal = null;
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>((input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (init?.method === "POST") {
        posts.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
        return Promise.resolve(
          refusal ? Response.json(refusal, { status: 422 }) : Response.json(work),
        );
      }
      if (url.endsWith("/assignments/people")) {
        return Promise.resolve(Response.json({ items: people }));
      }
      if (url.endsWith("/assignments/w1")) {
        return Promise.resolve(Response.json(shown));
      }
      if (url.includes("/assignments?")) {
        const list = url.includes("state=closed") ? [] : items;
        return Promise.resolve(
          Response.json({
            items: list,
            page: 1,
            page_size: 20,
            total: list.length,
            waiting: list.length,
          }),
        );
      }
      return Promise.resolve(
        Response.json({ error: { code: "x", message: "x" } }, { status: 401 }),
      );
    }),
  );
});

afterEach(() => {
  posts.length = 0;
  nav.query = "";
  nav.replace.mockReset();
  vi.unstubAllGlobals();
});

function renderPage() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ToastProvider>
          <StaffAssignmentsPage />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("StaffAssignmentsPage", () => {
  it("says in words that the work is late and opens the details", async () => {
    renderPage();

    const row = await screen.findByRole("button", { name: "Проверить аренду земли" });
    expect(screen.getByText(/просрочено/)).toBeTruthy();
    expect(screen.getByText("от: Бакыт Председатель · Теплица")).toBeTruthy();
    fireEvent.click(row);
    expect(nav.replace).toHaveBeenCalledWith("/analyst/assignments?open=w1");
  });

  it("explains an empty list of completed work", async () => {
    renderPage();
    await screen.findByText("Проверить аренду земли");

    fireEvent.click(screen.getByRole("button", { name: "Завершённые" }));

    expect(await screen.findByText("Завершённых поручений нет")).toBeTruthy();
  });

  it("reports the work with a few words", async () => {
    nav.query = "open=w1";
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Готово" }));
    fireEvent.change(await screen.findByLabelText("Что сделано, необязательно"), {
      target: { value: "Договор до 2040 года" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Готово" }));

    await waitFor(() => {
      expect(posts).toEqual([
        { url: "/api/v1/assignments/w1/finish", body: { report: "Договор до 2040 года" } },
      ]);
    });
  });

  it("does not send the work back without a remark", async () => {
    nav.query = "open=w1";
    shown = { ...work, status: "done", can_finish: false, can_judge: true };
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Вернуть" }));
    const confirm = await screen.findByRole("button", { name: "Вернуть" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("Что исправить"), { target: { value: "Нет выписки" } });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(posts[0]?.body).toEqual({ note: "Нет выписки" });
    });
  });

  it("checks the form and explains why a person does not fit", async () => {
    refusal = {
      error: {
        code: "validation.failed",
        message: "Данные не прошли проверку",
        details: [{ field: "assignee_id", code: "no_access", message: "no_access" }],
        request_id: "r",
      },
    };
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Дать поручение" }));
    const submit = await screen.findByRole("button", { name: "Дать поручение" });
    fireEvent.click(submit);
    expect(screen.getByText("Выберите, кому поручить")).toBeTruthy();
    expect(posts).toEqual([]);

    await screen.findByRole("option", { name: "Нурлан Осмонов · аналитик" });
    fireEvent.change(screen.getByLabelText("Кому"), { target: { value: "u1" } });
    expect(screen.getByText(/увидит и заместитель: Асель Асанова/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Что сделать"), { target: { value: "Позвонить" } });
    fireEvent.change(screen.getByLabelText("Срок"), { target: { value: "2099-01-10" } });
    fireEvent.click(submit);

    expect(await screen.findByText(/Этот сотрудник не видит заявку/)).toBeTruthy();
    expect(posts[0]?.body).toEqual({
      assignee_id: "u1",
      text: "Позвонить",
      due_on: "2099-01-10",
      application_id: null,
    });
  });
});
