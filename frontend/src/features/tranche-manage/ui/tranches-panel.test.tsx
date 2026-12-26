import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TranchesPanel, type TrancheArea } from "./tranches-panel";

const fetchMock = vi.fn<typeof fetch>();
const sent: [string, unknown][] = [];

const tranche = {
  id: "t1",
  project_id: "p1",
  position: 1,
  amount: 150000,
  purpose: "Аванс за оборудование",
  planned_on: "2027-01-15",
  status: "requested",
  note: null,
  decided_by: null,
  paid_on: null,
  conditions: [],
  blockers: [] as string[],
};
let items: Record<string, unknown>[] = [];

beforeEach(() => {
  items = [
    tranche,
    { ...tranche, id: "t2", position: 2, amount: 100000, status: "planned", purpose: "Монтаж" },
  ];
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "POST") {
      sent.push([url, typeof init.body === "string" ? JSON.parse(init.body) : null]);
      return Promise.resolve(Response.json(tranche));
    }
    return Promise.resolve(
      Response.json(
        url.endsWith("/tranches")
          ? { items, approved_amount: 400000, planned_amount: 250000, released_amount: 0 }
          : { items: [] },
      ),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

function renderPanel(area: TrancheArea) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <TranchesPanel projectId="p1" area={area} active />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("TranchesPanel", () => {
  it("asks the board for a reason when it rejects", async () => {
    renderPanel("board");

    fireEvent.click(await screen.findByRole("button", { name: "Отклонить" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    const confirm = dialog.getByRole("button", { name: "Отклонить" });
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.change(dialog.getByLabelText("Причина отказа"), { target: { value: "Нет сметы" } });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(sent).toEqual([
        ["/api/v1/portfolio/tranches/t1/decide", { approve: false, note: "Нет сметы" }],
      ]);
    });
  });

  it("says what a tranche waits for and blocks the approval", async () => {
    items = [{ ...tranche, blockers: ["Договор залога"] }];
    renderPanel("board");

    expect(await screen.findByText("Ждёт: Договор залога")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Одобрить" })).toHaveProperty("disabled", true);
  });

  it("does not let the plan exceed the approved amount", async () => {
    renderPanel("analyst");

    expect(await screen.findByText("Ждёт: предыдущий транш не выплачен")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Добавить транш" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Сумма, USD"), { target: { value: "150001" } });
    fireEvent.click(dialog.getByRole("button", { name: "Добавить" }));

    expect(dialog.getByText(/^Больше остатка/)).toBeTruthy();
    expect(sent).toEqual([]);
  });
});
