import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application, ApplicationStatus } from "@/entities/application";
import type { DocumentItem, DocumentItemList } from "@/entities/document";
import { DocumentReview } from "./document-review";

const fetchMock = vi.fn<typeof fetch>();
const sent: { url: string; body: unknown }[] = [];
let outdated = false;

const application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  title: null,
  sector_id: null,
  project_region_id: null,
  description: null,
  goals: null,
  new_jobs_count: null,
  planned_start_date: null,
  implementation_months: null,
  prohibited_flags: null,
  financing_type: null,
  total_project_cost: null,
  requested_amount: null,
  own_contribution: null,
  other_financing: 0,
  investment_term_months: null,
  current_annual_revenue: null,
  projected_annual_revenue: null,
  projected_annual_net_profit: null,
  payback_months: null,
  exit_strategy: null,
  exit_strategy_note: null,
  submitted_at: null,
  decision_due_at: null,
  withdrawal_reason: null,
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
} satisfies Application;

function version(id: string, number: number): DocumentItem["versions"][number] {
  return {
    id,
    application_id: "a1",
    kind: "business_plan",
    original_filename: `${id}.pdf`,
    mime_type: "application/pdf",
    size_bytes: 2048,
    text_status: "extracted",
    text_error: null,
    page_count: 3,
    created_at: "2026-12-02T09:00:00Z",
    version_no: number,
  };
}

function item(
  id: string,
  name: string,
  group: DocumentItem["requirement"]["group_code"],
  extra: Partial<DocumentItem> = {},
): DocumentItem {
  return {
    id,
    requirement: {
      code: id,
      group_code: group,
      name,
      hint: null,
      required_for: "submission",
      extensions: ["pdf"],
      kind: "business_plan",
    },
    status: "received",
    note: null,
    reviewed_at: null,
    versions: [version(`${id}-v1`, 1)],
    ...extra,
  };
}

const checklist: DocumentItemList = {
  items: [
    item("plan", "Бизнес-план", "business_plan", {
      versions: [version("plan-v2", 2), version("plan-v1", 1)],
    }),
    item("model", "Финансовая модель", "business_plan"),
    item("charter", "Устав", "legal", { status: "requested", versions: [] }),
    item("certificate", "Свидетельство", "legal", { status: "accepted" }),
  ],
  ready: { accepted: 1, required: 4 },
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (init?.method !== "POST") {
      return Promise.resolve(Response.json(checklist));
    }
    sent.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
    if (outdated) {
      return Promise.resolve(
        Response.json(
          { error: { code: "document.version_outdated", message: "Есть новая версия" } },
          { status: 409 },
        ),
      );
    }
    const result = { id: "plan", status: "accepted", info_request_id: null };
    return Promise.resolve(Response.json(url.endsWith("/return") ? { items: [result] } : result));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  outdated = false;
  vi.unstubAllGlobals();
});

function renderReview(status: ApplicationStatus = "in_review") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <DocumentReview application={{ ...application, status }} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("DocumentReview", () => {
  it("shows groups, readiness and earlier versions", async () => {
    renderReview();

    const plans = await screen.findByRole("region", { name: "Бизнес-план" });
    expect(within(plans).getByText("Прежние версии (1)")).toBeTruthy();
    expect(
      within(plans)
        .getByRole("link", { name: /plan-v2\.pdf/ })
        .getAttribute("href"),
    ).toBe("/api/v1/documents/plan-v2/download");
    const progress = screen.getByRole("progressbar", { name: "Принято 1 из 4 обязательных" });
    expect(progress.getAttribute("aria-valuenow")).toBe("1");
    expect(screen.queryByRole("button", { name: "Принять «Устав»" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Принять «Свидетельство»" })).toBeNull();
  });

  it("accepts the latest version in one click", async () => {
    renderReview();

    fireEvent.click(await screen.findByRole("button", { name: "Принять «Бизнес-план»" }));

    await waitFor(() => {
      expect(sent).toEqual([
        { url: "/api/v1/document-items/plan/accept", body: { document_id: "plan-v2" } },
      ]);
    });
  });

  it("does not offer to accept a file with a virus", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          ...checklist,
          items: [
            item("plan", "Бизнес-план", "business_plan", {
              versions: [{ ...version("plan-v1", 1), scan_status: "infected" }],
            }),
          ],
        }),
      ),
    );
    renderReview();

    expect(await screen.findByText("Найден вирус")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Принять/ })).toBeNull();
    expect(screen.getByRole("button", { name: /^Вернуть/ })).toBeTruthy();
  });

  it("returns two documents in one message", async () => {
    renderReview();

    fireEvent.click(
      await screen.findByRole("button", { name: "Вернуть «Бизнес-план» с замечанием" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Вернуть «Финансовая модель» с замечанием" }),
    );
    const send = screen.getByRole("button", { name: "Отправить замечания (2)" });
    expect(send.hasAttribute("disabled")).toBe(true);
    const [plan, model] = screen.getAllByLabelText("Замечание для заявителя");
    if (!plan || !model) {
      throw new Error("two remark fields are expected");
    }
    fireEvent.change(plan, { target: { value: "Нет раздела о рынке" } });
    fireEvent.change(model, { target: { value: "Нет расчёта на 2029 год" } });
    fireEvent.click(send);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Бизнес-план: Нет раздела о рынке")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(sent).toEqual([
        {
          url: "/api/v1/applications/a1/document-items/return",
          body: {
            items: [
              { id: "plan", note: "Нет раздела о рынке" },
              { id: "model", note: "Нет расчёта на 2029 год" },
            ],
            message: null,
          },
        },
      ]);
    });
  });

  it("explains why nothing can be returned while a request is open", async () => {
    renderReview("info_requested");

    expect(await screen.findByText(/Пока открыт запрос уточнений/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Принять/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Вернуть/ })).toBeNull();
  });

  it("offers to reload when the applicant uploaded a newer version", async () => {
    outdated = true;
    renderReview();

    fireEvent.click(await screen.findByRole("button", { name: "Принять «Бизнес-план»" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Есть новая версия");
    expect(screen.getByRole("button", { name: "Обновить список" })).toBeTruthy();
  });
});
