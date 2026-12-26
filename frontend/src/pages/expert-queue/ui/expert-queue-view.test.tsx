import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { ExpertQueueView } from "./expert-queue-view";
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

describe("ExpertQueueView", () => {
  it("lists requests that wait for an answer apart from finished ones", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        items: [
          opinion,
          {
            ...opinion,
            id: "o2",
            application_id: "a2",
            application_title: "Сад",
            is_overdue: true,
          },
          {
            ...opinion,
            id: "o3",
            application_id: "a3",
            application_title: "Пансионат",
            status: "submitted",
            verdict: "negative",
            body: "Права не подтверждены.",
            submitted_at: "2026-12-24T08:00:00Z",
            can_submit: false,
          },
        ],
      }),
    );
    show(<ExpertQueueView />);

    const waiting = within(await screen.findByRole("region", { name: "Ждут ответа" }));
    expect(waiting.getByRole("link", { name: "Малая ГЭС" }).getAttribute("href")).toBe(
      "/ru/expert/applications/a1",
    );
    expect(waiting.getByText("до 13 янв. 2027 г.")).toBeTruthy();
    expect(waiting.getByText("срок был 13 янв. 2027 г.")).toBeTruthy();
    const done = within(screen.getByRole("region", { name: "Отправлено и закрыто" }));
    expect(done.getByText("Отрицательное")).toBeTruthy();
  });
});
