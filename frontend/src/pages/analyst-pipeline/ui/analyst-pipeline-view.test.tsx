import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalystPipelineView } from "./analyst-pipeline-view";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/pipeline",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

function item(id: string, overdue: boolean) {
  return {
    id,
    number: `APP-00000${id}`,
    title: `Проект ${id}`,
    status: "in_review",
    organization_name: "ОсОО «Пример»",
    sector_id: null,
    requested_amount: 400_000,
    assigned_analyst_id: null,
    assigned_analyst_name: null,
    rule_overall: "eligible",
    submitted_at: "2026-12-01T10:00:00Z",
    decision_due_at: "2099-02-01T10:00:00Z",
    created_at: "2026-12-01T09:00:00Z",
    current_stage: {
      code: "concept",
      name: "Концепция",
      position: 2,
      total: 4,
      due_at: overdue ? "2026-12-10T12:00:00Z" : "2099-01-10T12:00:00Z",
      is_overdue: overdue,
      is_paused: false,
    },
  };
}

function serve(items: unknown[]) {
  fetchMock.mockImplementation((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    return Promise.resolve(
      Response.json(
        url.includes("/references/")
          ? { items: [] }
          : {
              columns: [
                {
                  key: "concept",
                  title: "Концепция",
                  status: "in_review",
                  stage_code: "concept",
                  total: items.length,
                  items,
                },
              ],
            },
      ),
    );
  });
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AnalystPipelineView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  search = "";
  vi.unstubAllGlobals();
});

describe("AnalystPipelineView", () => {
  it("counts the work and leads to the overdue stages", async () => {
    serve([item("1", true), item("2", false), item("3", false)]);
    renderView();

    expect(await screen.findByText(/3 заявки в работе/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "просрочен 1 этап" }).getAttribute("href")).toBe(
      "/ru/analyst/applications?stage_overdue=1",
    );
    expect(screen.getByRole("button", { name: "Все" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Мои" }));
    expect(replace).toHaveBeenCalledWith("/ru/analyst/pipeline?mine=1");
  });

  it("keeps my filter in the link and says when nothing is overdue", async () => {
    search = "mine=1";
    serve([item("1", false)]);
    renderView();

    expect(await screen.findByText(/1 заявка в работе, просроченных этапов нет/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /просроч/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Все" }));
    expect(replace).toHaveBeenCalledWith("/ru/analyst/pipeline");
  });
});
