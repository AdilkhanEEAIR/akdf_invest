import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsPanel } from "./reports-panel";

const fetchMock = vi.fn<typeof fetch>();
let reports: unknown[] = [];
const posted: unknown[] = [];

const report = (status: string) => ({
  id: "r1",
  application_id: "a1",
  kind: "presentation",
  status,
  locale: "ru",
  filename: status === "ready" ? "APP-000001-presentation.pptx" : null,
  size_bytes: status === "ready" ? 40960 : null,
  job_id: "j1",
  created_at: "2026-12-13T09:00:00Z",
  updated_at: "2026-12-13T09:00:05Z",
});

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    if (urlOf(input).endsWith("/reports") && init?.method === "POST") {
      posted.push(typeof init.body === "string" ? JSON.parse(init.body) : null);
      reports = [report("pending")];
      return Promise.resolve(Response.json({ report_id: "r1", job_id: "j1" }, { status: 202 }));
    }
    return Promise.resolve(Response.json({ items: reports }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  reports = [];
  posted.length = 0;
  vi.unstubAllGlobals();
});

function renderPanel(canGenerate = true) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ReportsPanel applicationId="a1" canGenerate={canGenerate} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ReportsPanel", () => {
  it("starts a presentation and links the file when it is ready", async () => {
    renderPanel();

    expect(await screen.findByText("Документов пока нет")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Excel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Меморандум" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Презентация" }));

    expect(await screen.findByText("Формируется…")).toBeTruthy();
    expect(posted).toEqual([{ kind: "presentation", locale: "ru" }]);
    reports = [report("ready")];

    const link = await screen.findByRole(
      "link",
      { name: "Скачать APP-000001-presentation.pptx" },
      { timeout: 4000 },
    );
    expect(link.getAttribute("href")).toBe("/api/v1/reports/r1/download");
    const item = within(screen.getByRole("list", { name: "Сформированные файлы" }));
    expect(item.getByText("Презентация")).toBeTruthy();
    expect(item.getByText("Готов")).toBeTruthy();
  });

  it("only lists files for viewers", async () => {
    reports = [report("ready")];
    renderPanel(false);

    expect(await screen.findByRole("link", { name: /Скачать/ })).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole("button")).toBeNull();
    });
  });
});
