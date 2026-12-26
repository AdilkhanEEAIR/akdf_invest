import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { OpinionForm } from "./opinion-form";
import type { ExpertOpinion } from "@/entities/expert-opinion";
import type { ReactNode } from "react";

const fetchMock = vi.fn<typeof fetch>();
const opinion: ExpertOpinion = {
  id: "o1",
  application_id: "a1",
  application_number: "APP-000001",
  application_title: "Малая ГЭС",
  expertise: "legal",
  assigned_to_id: "u1",
  assigned_to_name: "Эксперт",
  requested_by_name: "Айбек",
  question: "Проверьте право на землю",
  due_on: "2027-01-13",
  is_overdue: false,
  status: "requested",
  verdict: null,
  body: null,
  created_at: "2026-12-25T08:00:00Z",
  submitted_at: null,
  can_submit: true,
};

function show(children: ReactNode) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>{children}</ToastProvider>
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

describe("OpinionForm", () => {
  it("checks the opinion and asks before sending it", async () => {
    fetchMock.mockResolvedValue(Response.json({ ...opinion, status: "submitted" }));
    show(<OpinionForm opinion={opinion} />);

    fireEvent.click(screen.getByRole("button", { name: "Отправить заключение" }));
    expect(screen.getByText("Выберите вывод")).toBeTruthy();
    expect(screen.getByText("Напишите хотя бы 20 символов")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "С замечаниями" }));
    fireEvent.change(screen.getByLabelText("Текст заключения"), {
      target: { value: " Право на землю подтверждено частично. " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить заключение" }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Отправить заключение",
      }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    const body = fetchMock.mock.calls[0]?.[1]?.body;
    expect(typeof body === "string" ? JSON.parse(body) : null).toEqual({
      verdict: "with_remarks",
      body: "Право на землю подтверждено частично.",
    });
    expect(await screen.findByText("Заключение отправлено")).toBeTruthy();
  });
});
