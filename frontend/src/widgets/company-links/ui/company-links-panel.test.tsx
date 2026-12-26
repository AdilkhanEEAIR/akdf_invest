import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { CompanyLinksPanel } from "./company-links-panel";

const item = {
  participant: {
    id: "p1",
    name: "Исаков Бакыт",
    kind: "person",
    relations: [{ relation: "founder", detail: "70%" }],
  },
  other: {
    id: "p2",
    name: "ОсОО «Сосед»",
    relations: [{ relation: "manager", detail: "Директор" }],
    application: { id: "a2", number: "APP-000002", title: "Теплицы" },
  },
  match: "possible",
  decided_by: null,
};
const manual = {
  id: "l1",
  name: "Исакова Айгуль",
  kind: "person",
  inn: null,
  relation: "relative",
  detail: "Сестра учредителя",
  added_by: "Айбек Аналитиков",
};
const base = { can_edit: true, items: [item], manual: [manual], members: [] };
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function show(before: object, after: object = before) {
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(Response.json((init?.method ?? "GET") === "GET" ? before : after)),
  );
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <CompanyLinksPanel applicationId="a1" />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function sent(method: string): unknown {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  const body = call?.[1]?.body;
  return typeof body === "string" ? JSON.parse(body) : null;
}

describe("CompanyLinksPanel", () => {
  it("asks about a possible match and hides a rejected one", async () => {
    show(base, {
      ...base,
      items: [{ ...item, match: "rejected", decided_by: "Айбек Аналитиков" }],
    });

    expect(await screen.findByText("Возможно, тот же человек")).toBeTruthy();
    expect(screen.getByText("руководитель (Директор)")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Теплицы, APP-000002" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /это разные лица/ }));

    expect(await screen.findAllByText("Другие люди: 1")).toBeTruthy();
    expect(screen.getByText(/в других заявках не встречаются/)).toBeTruthy();
    expect(sent("PUT")).toEqual({ participant_id: "p1", other_id: "p2", is_same: false });
  });

  it("requires an explanation for a manual link", async () => {
    show(base);
    fireEvent.click(await screen.findByRole("button", { name: "Добавить связь" }));
    fireEvent.change(await screen.findByLabelText("Фамилия и имя"), {
      target: { value: "Асанов Эмиль" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
    expect(screen.getByText("Поясните, откуда это известно.")).toBeTruthy();
    expect(sent("POST")).toBeNull();

    fireEvent.change(screen.getByLabelText("Пояснение"), { target: { value: "Со слов" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
    await waitFor(() => {
      expect(sent("POST")).toEqual({
        kind: "person",
        name: "Асанов Эмиль",
        inn: null,
        relation: "relative",
        detail: "Со слов",
      });
    });
  });

  it("only shows links to those who cannot edit", async () => {
    show({ ...base, can_edit: false });
    expect(await screen.findByText("Исакова Айгуль")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
