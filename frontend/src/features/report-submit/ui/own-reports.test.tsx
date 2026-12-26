import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OwnReports } from "./own-reports";

const fetchMock = vi.fn<typeof fetch>();
const upload = vi.hoisted(() => vi.fn<(path: string, options: { form: FormData }) => unknown>());

vi.mock("@/shared/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiUpload: upload,
}));

const report = {
  id: "r1",
  project_id: "p1",
  period: "2026-Q3",
  due_on: "2026-10-30",
  status: "returned",
  overdue: false,
  revenue: 90000,
  net_profit: 1000,
  jobs: 12,
  comment: null,
  note: "Выручка указана с НДС",
  file: null,
  submitted_on: "2026-10-12",
  checked_on: "2026-10-14",
  checked_by: null,
};
const items = [{ ...report, id: "r2", period: "2026-Q2", status: "accepted", note: null }, report];

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  upload.mockResolvedValue({ ...report, status: "submitted", note: null });
  fetchMock.mockResolvedValue(Response.json({ items }));
});

afterEach(() => {
  fetchMock.mockReset();
  upload.mockReset();
  vi.unstubAllGlobals();
});

describe("OwnReports", () => {
  it("puts the awaited report first and sends a loss", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <OwnReports projectId="p1" active />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const rows = await screen.findAllByRole("heading", { level: 3 });
    expect(rows.map((row) => row.textContent)).toEqual(["III кв. 2026", "II кв. 2026"]);
    fireEvent.click(screen.getByRole("button", { name: /^Заполнить отчёт: III/ }));
    const form = within(await screen.findByRole("dialog"));
    expect(form.getByText(/Выручка указана с НДС/)).toBeTruthy();
    const jobs = form.getByLabelText("Рабочие места");
    fireEvent.change(jobs, { target: { value: "-1" } });
    fireEvent.click(form.getByRole("button", { name: "Отправить фонду" }));
    expect(upload).not.toHaveBeenCalled();

    fireEvent.change(jobs, { target: { value: "14" } });
    fireEvent.change(form.getByLabelText("Чистая прибыль, USD"), { target: { value: "-500" } });
    fireEvent.click(form.getByRole("button", { name: "Отправить фонду" }));

    await waitFor(() => {
      expect(upload).toHaveBeenCalledTimes(1);
    });
    const [path, options] = upload.mock.calls[0] ?? ["", { form: new FormData() }];
    expect(path).toBe("/portfolio/reports/r1/submit");
    expect(Object.fromEntries(options.form)).toEqual({
      revenue: "90000",
      net_profit: "-500",
      jobs: "14",
      comment: "",
    });
  });
});
