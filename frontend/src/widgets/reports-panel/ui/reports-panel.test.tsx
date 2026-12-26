import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsPanel } from "./reports-panel";

const fetchMock = vi.fn<typeof fetch>();
let reports: unknown[] = [];
let rounds: unknown[] = [];
const posted: unknown[] = [];

const report = (status: string, overrides: Record<string, unknown> = {}) => ({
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
  ...overrides,
});

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url.endsWith("/voting")) {
      return Promise.resolve(Response.json({ enabled: true, rounds }));
    }
    if (url.endsWith("/reports") && init?.method === "POST") {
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
  rounds = [];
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

function row(kind: string) {
  const item = screen
    .getAllByRole("listitem")
    .find((candidate) => candidate.getAttribute("data-kind") === kind);
  if (!item) {
    throw new Error(kind);
  }
  return within(item);
}

describe("ReportsPanel", () => {
  it("lists the files and makes the memorandum the first step", async () => {
    renderPanel();

    const list = await screen.findByRole("list", { name: "Сформированные файлы" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    expect(
      row("dossier")
        .getByRole("button", { name: "Сформировать: Досье проекта" })
        .getAttribute("data-variant"),
    ).toBe("outline");
    expect(row("memorandum").getByText("Ещё не формировался")).toBeTruthy();
    expect(
      row("memorandum")
        .getByRole("button", { name: "Сформировать: Меморандум" })
        .getAttribute("data-variant"),
    ).toBe("default");
    expect(
      row("excel_export")
        .getByRole("button", { name: "Сформировать: Excel" })
        .getAttribute("data-variant"),
    ).toBe("outline");
  });

  it("starts a presentation and links the file when it is ready", async () => {
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Сформировать: Презентация" }));

    expect(await screen.findByText("Формируется…")).toBeTruthy();
    expect(posted).toEqual([{ kind: "presentation", locale: "ru" }]);
    expect(row("excel_export").getByRole("button", { name: "Сформировать: Excel" })).toBeTruthy();
    reports = [report("ready")];
    const link = await screen.findByRole(
      "link",
      { name: "Скачать APP-000001-presentation.pptx" },
      { timeout: 4000 },
    );
    expect(link.getAttribute("href")).toBe("/api/v1/reports/r1/download");
    expect(row("presentation").getByText(/^Сформирован 13 дек\. 2026/)).toBeTruthy();
    expect(
      row("presentation")
        .getByRole("button", { name: "Сформировать заново: Презентация" })
        .getAttribute("data-variant"),
    ).toBe("ghost");
  });

  it("offers to repeat a failed file and folds the earlier versions", async () => {
    reports = [
      report("failed", { id: "r3", created_at: "2026-12-15T09:00:00Z" }),
      report("ready", { id: "r2", created_at: "2026-12-14T09:00:00Z" }),
    ];
    renderPanel();

    expect(await screen.findByText(/^Не удалось сформировать 15 дек\. 2026/)).toBeTruthy();
    expect(
      row("presentation").getByRole("button", { name: "Повторить: Презентация" }),
    ).toBeTruthy();
    const older = screen.getByText("Прежние версии: 1").closest("details");
    expect(older?.open).toBe(false);
    expect(
      within(older ?? document.body)
        .getByRole("link", { name: "Скачать APP-000001-presentation.pptx" })
        .getAttribute("href"),
    ).toBe("/api/v1/reports/r2/download");
  });

  it("tells how long the dossier is kept and never offers it to viewers", async () => {
    reports = [
      report("ready", {
        id: "r9",
        kind: "dossier",
        filename: "APP-000001-dossier.zip",
        updated_at: "2026-12-26T09:00:00Z",
      }),
    ];
    renderPanel(false);

    expect(
      await screen.findByRole("link", { name: "Скачать APP-000001-dossier.zip" }),
    ).toBeTruthy();
    expect(row("dossier").getByText(/ · хранится до 2 янв\./)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("only lists ready files for viewers and adds the protocol after the vote", async () => {
    reports = [report("ready")];
    rounds = [
      {
        position: 1,
        opened_at: "2026-12-10T09:00:00Z",
        closed_at: "2026-12-12T09:00:00Z",
        result: "approved",
        quorum: 3,
        proposal: { amount: 400000, share_percent: 40, conditions: null, rationale: "Проект" },
        members: [],
        voted: 3,
        can_vote: false,
        my_vote: null,
        votes: null,
      },
    ];
    renderPanel(false);

    expect(await screen.findByRole("link", { name: /Скачать/ })).toBeTruthy();
    await waitFor(() => {
      expect(
        screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")),
      ).toEqual(["Сформировать: Протокол правления"]);
    });
    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("data-kind"))).toEqual([
      "presentation",
      "board_protocol",
    ]);
  });
});
