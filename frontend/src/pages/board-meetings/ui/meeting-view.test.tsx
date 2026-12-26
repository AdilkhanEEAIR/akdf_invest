import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { MeetingView } from "./meeting-view";
import { MeetingsView } from "./meetings-view";
import type { Meeting } from "@/entities/meeting";
import type { ReactNode } from "react";

const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/meetings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const held: Meeting = {
  id: "m1",
  number: 1,
  held_at: "2026-12-26T04:00:00Z",
  place: "Малый зал",
  status: "held",
  can_hold: false,
  items: [
    {
      application_id: "a1",
      number: "APP-000001",
      title: "Интенсивный сад",
      organization_name: "ОсОО «Чуй Сад»",
      requested_amount: 400_000,
      status: "approved",
      speaker_id: "u1",
      speaker_name: "Айбек",
      result: "approved",
      votes: { in_favour: 3, against: 0, abstained: 0, recused: 0, silent: 2 },
    },
  ],
};
const planned: Meeting = {
  ...held,
  id: "m2",
  number: 2,
  status: "planned",
  items: held.items.map((item) => ({ ...item, status: "committee", result: null, votes: null })),
};
const free = {
  organization_name: "ОсОО",
  requested_amount: 100_000,
  analyst_id: "u1",
};
const candidates = {
  applications: [
    { ...free, id: "a1", number: "APP-000001", title: "Сад" },
    { ...free, id: "a2", number: "APP-000002", title: "Склад" },
  ],
  speakers: [{ id: "u1", full_name: "Айбек" }],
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

function answer(routes: Record<string, unknown>) {
  fetchMock.mockImplementation((input) => {
    const path = input instanceof Request ? input.url : input.toString();
    const found = Object.keys(routes).find((key) => path.endsWith(key));
    return Promise.resolve(found ? Response.json(routes[found]) : new Response(null));
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("MeetingsView", () => {
  it("splits planned and past meetings and lets only the analyst plan", async () => {
    answer({ "/meetings": { items: [planned, held] } });
    show(<MeetingsView role="board" />);

    const next = within(await screen.findByRole("region", { name: "Запланированы" }));
    expect(next.getByRole("link", { name: "Заседание № 2" }).getAttribute("href")).toBe(
      "/ru/board/meetings/m2",
    );
    expect(
      within(screen.getByRole("region", { name: "Прошли" })).getByText("Состоялось"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Собрать заседание" })).toBeNull();
  });

  it("sends the agenda in the chosen order", async () => {
    answer({ "/candidates": candidates, "/meetings": { items: [] } });
    show(<MeetingsView role="analyst" />);

    fireEvent.click(await screen.findByRole("button", { name: "Собрать заседание" }));
    fireEvent.change(await screen.findByLabelText("Место"), { target: { value: "Зал" } });
    fireEvent.click(await screen.findByLabelText("APP-000001 · Сад"));
    fireEvent.click(screen.getByLabelText("APP-000002 · Склад"));
    fireEvent.click(screen.getByRole("button", { name: "Поднять выше: APP-000002 · Склад" }));
    fireEvent.click(screen.getByRole("button", { name: "Назначить заседание" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
    });
    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body;
    const body: unknown = typeof sent === "string" ? JSON.parse(sent) : null;
    expect(body).toMatchObject({
      place: "Зал",
      items: [
        { application_id: "a2", speaker_id: "u1" },
        { application_id: "a1", speaker_id: "u1" },
      ],
    });
  });
});

describe("MeetingView", () => {
  it("offers the minutes and extracts after the meeting", async () => {
    answer({ "/meetings/m1": held });
    show(<MeetingView role="board" meetingId="m1" />);

    expect(
      await screen.findByText("За 3, против 0, воздержались 0, самоотвод 0, не голосовали 2"),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Скачать протокол" }).getAttribute("href")).toBe(
      "/api/v1/meetings/m1/files/protocol?locale=ru",
    );
    expect(screen.getByRole("link", { name: "Выписка по APP-000001" }).getAttribute("href")).toBe(
      "/api/v1/meetings/m1/extracts/a1?locale=ru",
    );
    expect(screen.queryByRole("button", { name: "Изменить" })).toBeNull();
  });

  it("keeps the held button closed until the day comes", async () => {
    answer({ "/meetings/m2": planned });
    show(<MeetingView role="analyst" meetingId="m2" />);

    const button = await screen.findByRole("button", { name: "Отметить: состоялось" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Кнопка откроется в день заседания.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Скачать протокол" })).toBeNull();
  });
});
