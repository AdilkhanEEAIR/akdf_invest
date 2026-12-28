import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PartnerListPage } from "./partner-list-page";

const fetchMock = vi.fn<typeof fetch>();
const partner = {
  id: "p1",
  name: "ОсОО «Вымышленный Консультант»",
  kind: "consultant",
  region_id: "r1",
  languages: ["ru", "en"],
  about: "Помогаем собрать бизнес-план.",
  contact: "partner@example.test",
  accredited_until: "2027-12-31",
};
const region = {
  id: "r1",
  code: "chuy",
  name_ru: "Чуйская область",
  name_ky: "Чүй облусу",
  name_en: "Chuy region",
  latitude: 42.8,
  longitude: 74.6,
  is_active: true,
};

function urls(): string[] {
  return fetchMock.mock.calls.map(([input]) =>
    input instanceof Request ? input.url : input.toString(),
  );
}

function show() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <PartnerListPage />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "POST") {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url.includes("/references/regions")) {
      return Promise.resolve(Response.json({ items: [region] }));
    }
    const items = url.includes("kind=lawyer") ? [] : [partner];
    return Promise.resolve(Response.json({ items, page: 1, page_size: 20, total: items.length }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("PartnerListPage", () => {
  it("shows contacts and says the fund is not responsible", async () => {
    show();

    expect(await screen.findByText("ОсОО «Вымышленный Консультант»")).toBeTruthy();
    const card = within(screen.getByRole("article"));
    expect(card.getByText("Консультант")).toBeTruthy();
    expect(await card.findByText("Чуйская область")).toBeTruthy();
    expect(
      card.getByRole("link", { name: "Контакт: partner@example.test" }).getAttribute("href"),
    ).toBe("mailto:partner@example.test");
    expect(screen.getByText(/Фонд не отвечает за работу партнёров/)).toBeTruthy();
  });

  it("filters by kind and explains an empty result", async () => {
    show();
    await screen.findByRole("article");

    fireEvent.click(screen.getByRole("button", { name: "Юрист" }));

    expect(await screen.findByText("По этому отбору никого нет")).toBeTruthy();
    expect(urls().some((url) => url.includes("kind=lawyer"))).toBe(true);
  });

  it("checks the request before sending it", async () => {
    show();
    await screen.findByRole("article");
    const send = screen.getByRole("button", { name: "Отправить заявку" });

    fireEvent.click(send);
    expect(screen.getByText("Выберите хотя бы один язык")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Название организации"), {
      target: { value: "Бюро оценки" },
    });
    fireEvent.change(screen.getByLabelText("Чем занимаетесь"), { target: { value: "appraiser" } });
    for (const select of screen.getAllByLabelText("Регион")) {
      fireEvent.change(select, { target: { value: "r1" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Русский" }));
    fireEvent.change(screen.getByLabelText("Чем помогаете компаниям"), {
      target: { value: "Оцениваем имущество и доли в компаниях" },
    });
    fireEvent.change(screen.getByLabelText("Рабочий телефон или почта"), {
      target: { value: "buro@example.test" },
    });
    fireEvent.click(send);

    await waitFor(() => {
      expect(screen.getByText("Заявка отправлена")).toBeTruthy();
    });
    expect(screen.getByText("Заявка сейчас на этом шаге.")).toBeTruthy();
    const body = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body;
    expect(JSON.parse(body as string)).toMatchObject({ kind: "appraiser", languages: ["ru"] });
  });
});
