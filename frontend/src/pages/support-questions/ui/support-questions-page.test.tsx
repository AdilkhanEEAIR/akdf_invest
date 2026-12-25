import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { SupportQuestionsPage } from "./support-questions-page";

const fetchMock = vi.fn<typeof fetch>();
const posts: { url: string; body: unknown }[] = [];
let taken = false;

const guest = {
  id: "q1",
  question: "Можно ли участвовать двум компаниям?",
  locale: "ky",
  asked_by: null,
  organization: null,
  status: "new",
  answer: null,
  handled_by: null,
  created_at: "2026-12-24T10:00:00Z",
  handled_at: null,
};
const applicant = {
  ...guest,
  id: "q2",
  question: "Нужна ли печать?",
  locale: "ru",
  asked_by: "Асель Токтогулова",
  organization: "ОсОО «Агро»",
};
const handled = {
  ...applicant,
  id: "q3",
  question: "Нужен ли нотариус?",
  status: "answered",
  answer: "Нет, не нужен.",
  handled_by: "Аналитик Демо",
  handled_at: "2020-12-20T10:00:00Z",
};
let fresh: object[] = [];

beforeEach(() => {
  fresh = [guest, applicant];
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "POST") {
      posts.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
      fresh = [applicant];
      return Promise.resolve(
        taken
          ? Response.json(
              { error: { code: "resource.conflict", message: "Конфликт", request_id: "r" } },
              { status: 409 },
            )
          : Response.json({ ...handled, id: "q1" }),
      );
    }
    const items = url.includes("handled=true") ? [handled] : fresh;
    return Promise.resolve(
      Response.json({
        items,
        page: 1,
        page_size: 20,
        total: items.length,
        new_total: fresh.length,
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  posts.length = 0;
  taken = false;
  vi.unstubAllGlobals();
});

function renderPage() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <SupportQuestionsPage />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function row(text: string) {
  const item = (await screen.findByText(text)).closest("li");
  if (!item) {
    throw new Error("row is missing");
  }
  return within(item);
}

describe("SupportQuestionsPage", () => {
  it("shows who is waiting and keeps handled questions apart", async () => {
    renderPage();

    expect(await screen.findByText("Ждут ответа 2 вопроса")).toBeTruthy();
    expect((await row(guest.question)).getByText("Гость · на кыргызском")).toBeTruthy();
    expect(
      (await row(applicant.question)).getByText("Асель Токтогулова, ОсОО «Агро» · на русском"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Разобранные" }));

    const done = await row(handled.question);
    expect(done.getByText("Нет, не нужен.")).toBeTruthy();
    expect(done.getByText(/^Ответ: Аналитик Демо · 20 дек/)).toBeTruthy();
    expect(done.queryByRole("button")).toBeNull();
  });

  it("asks before sending and removes the answered question from the list", async () => {
    renderPage();

    const first = await row(guest.question);
    fireEvent.click(first.getByRole("button", { name: "Ответить" }));
    const send = first.getByRole("button", { name: "Отправить ответ" });
    expect(send).toHaveProperty("disabled", true);
    fireEvent.change(first.getByLabelText("Ответ"), { target: { value: "  Да, можно.  " } });
    fireEvent.click(send);
    expect(posts).toEqual([]);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Отправить" }),
    );

    await waitFor(() => {
      expect(screen.queryByText(guest.question)).toBeNull();
    });
    expect(posts).toEqual([
      { url: "/api/v1/support/questions/q1/answer", body: { answer: "Да, можно." } },
    ]);
    expect(screen.getByText("Ответ отправлен")).toBeTruthy();
    expect(screen.getByText("Ждёт ответа 1 вопрос")).toBeTruthy();
  });

  it("says when a colleague was faster", async () => {
    taken = true;
    renderPage();

    fireEvent.click(
      (await row(guest.question)).getByRole("button", { name: "Закрыть без ответа" }),
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Закрыть вопрос",
      }),
    );

    expect(await screen.findByText("Вопрос уже разобрал другой сотрудник")).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText(guest.question)).toBeNull();
    });
  });
});
