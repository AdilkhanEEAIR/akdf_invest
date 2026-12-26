import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContractsPanel } from "./contracts-panel";

const fetchMock = vi.fn<typeof fetch>();
const sent: [string, unknown][] = [];

const contract = {
  id: "c2",
  project_id: "p1",
  kind: "investment",
  version_no: 2,
  status: "draft",
  terms: {
    application_number: "APP-000003",
    amount: 400000,
    share_percent: 40,
    company_name: "ОсОО «Пример»",
    fund_signatory: "Асанов Марат",
    special_terms: null,
  },
  signed_on: null,
  has_scan: false,
  created_at: "2026-12-20T08:00:00Z",
  created_by: "Анна Аналитик",
  approvals: [] as unknown[],
};
const returned = {
  ...contract,
  id: "c1",
  version_no: 1,
  status: "cancelled",
  approvals: [
    {
      position: 1,
      approver_id: "u1",
      approver_name: "Пётр Юрист",
      decision: "returned",
      note: "Нет срока возврата",
      decided_at: "2026-12-19T08:00:00Z",
    },
  ],
};
const approvers = [
  { id: "u1", full_name: "Пётр Юрист", role: "expert", expertise: "legal" },
  { id: "u2", full_name: "Вера Правление", role: "board", expertise: null },
];

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "POST") {
      sent.push([url, typeof init.body === "string" ? JSON.parse(init.body) : null]);
      return Promise.resolve(
        url.endsWith("/p1/contracts")
          ? Response.json(
              {
                error: {
                  code: "contract.data_missing",
                  message: "missing",
                  details: [{ field: "company_account", code: "required", message: "required" }],
                },
              },
              { status: 409 },
            )
          : Response.json(contract),
      );
    }
    if (url.includes("/compare/")) {
      return Promise.resolve(
        Response.json({
          items: [{ field: "special_terms", before: null, after: "Возврат за 60 дней" }],
        }),
      );
    }
    return Promise.resolve(
      Response.json({ items: url.endsWith("/approvers") ? approvers : [contract, returned] }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

function renderPanel(canManage = true) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ContractsPanel projectId="p1" canManage={canManage} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ContractsPanel", () => {
  it("sends a draft to approvers in the chosen order", async () => {
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "На согласование" }));
    const dialog = within(await screen.findByRole("dialog"));
    const field = await dialog.findByLabelText("Согласующий");
    fireEvent.change(field, { target: { value: "u1" } });
    fireEvent.change(dialog.getByLabelText("Согласующий"), { target: { value: "u2" } });
    fireEvent.click(
      dialog.getByRole("button", { name: "Поднять выше: Вера Правление, член правления" }),
    );
    fireEvent.click(dialog.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(sent).toEqual([["/api/v1/contracts/c2/send", { approver_ids: ["u2", "u1"] }]]);
    });
  });

  it("names the data that is missing", async () => {
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Собрать" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Собрать договор" }));
    expect(dialog.getByText("Укажите имя и фамилию")).toBeTruthy();
    fireEvent.change(dialog.getByLabelText("Кто подписывает от фонда"), {
      target: { value: "Асанов Марат" },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Собрать договор" }));

    expect(await dialog.findByText("Счёт компании")).toBeTruthy();
  });

  it("shows the history without actions to the board", async () => {
    renderPanel(false);

    expect(await screen.findByText("Нет срока возврата")).toBeTruthy();
    expect(screen.getByText("Прежние версии: 1")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "На согласование" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Сравнить с версией 2" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText("Возврат за 60 дней")).toBeTruthy();
    expect(dialog.getByText("не указано")).toBeTruthy();
  });
});
