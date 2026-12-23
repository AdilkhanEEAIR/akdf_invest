import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/entities/application";
import { AnalystInfoRequest } from "./analyst-info-request";
import { ApplicantInfoResponse, ClosedInfoRequests } from "./applicant-info-response";

const fetchMock = vi.fn<typeof fetch>();

const application: Application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  title: "Проект",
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
};

function request(overrides: Record<string, unknown>) {
  return {
    id: "r1",
    application_id: "a1",
    message: "Уточните срок поставки оборудования",
    due_at: "2027-01-10T23:59:59Z",
    status: "open",
    response_message: null,
    responded_at: null,
    created_at: "2026-12-05T10:00:00Z",
    ...overrides,
  };
}

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function serve(list: unknown[], action: unknown) {
  fetchMock.mockImplementation((input, init) =>
    Promise.resolve(Response.json(init?.method === "POST" ? action : { items: list })),
  );
}

function bodyOf(suffix: string): unknown {
  const call = fetchMock.mock.calls.find(
    ([input, init]) => urlOf(input).endsWith(suffix) && init?.method === "POST",
  );
  const body = call?.[1]?.body;
  return typeof body === "string" ? JSON.parse(body) : null;
}

function renderWith(ui: ReactNode) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("AnalystInfoRequest", () => {
  it("shows nothing for a decided application without requests", async () => {
    serve([], null);
    renderWith(<AnalystInfoRequest application={{ ...application, status: "approved" }} />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Запросы уточнений" })).toBeNull();
    });
  });

  it("asks the applicant a question with a deadline", async () => {
    serve([], request({}));
    renderWith(<AnalystInfoRequest application={application} />);

    fireEvent.click(await screen.findByRole("button", { name: "Запросить уточнение" }));
    fireEvent.change(screen.getByLabelText("Что нужно уточнить"), {
      target: { value: "Уточните срок поставки оборудования" },
    });
    fireEvent.change(screen.getByLabelText("Ответить до, необязательно"), {
      target: { value: "2027-01-10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить запрос" }));

    await waitFor(() => {
      expect(bodyOf("/info-requests")).toEqual({
        message: "Уточните срок поставки оборудования",
        due_at: "2027-01-10T23:59:59Z",
      });
    });
  });

  it("cancels the open request", async () => {
    serve([request({})], request({ status: "cancelled" }));
    renderWith(<AnalystInfoRequest application={{ ...application, status: "info_requested" }} />);

    fireEvent.click(await screen.findByRole("button", { name: "Отменить запрос" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Отменить запрос",
      }),
    );

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("/r1/cancel"))).toBe(
        true,
      );
    });
    expect(screen.queryByRole("button", { name: "Запросить уточнение" })).toBeNull();
  });
});

describe("ApplicantInfoResponse", () => {
  it("answers the open question from the card", async () => {
    serve(
      [request({}), request({ id: "r0", status: "answered", response_message: "Ответ раньше" })],
      request({ status: "answered" }),
    );
    renderWith(
      <>
        <ApplicantInfoResponse applicationId="a1" />
        <ClosedInfoRequests applicationId="a1" />
      </>,
    );

    expect((await screen.findAllByText("Уточните срок поставки оборудования"))[0]).toBeTruthy();
    expect(screen.getByText("Ответить до 10 января 2027 г.")).toBeTruthy();
    expect(screen.getByText("Ответ раньше")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Ваш ответ"), { target: { value: "Поставка в марте" } });
    fireEvent.click(screen.getByRole("button", { name: "Отправить ответ" }));

    await waitFor(() => {
      expect(bodyOf("/r1/respond")).toEqual({ response_message: "Поставка в марте" });
    });
  });

  it("puts the cursor into the answer when opened from the overview", async () => {
    window.history.replaceState(null, "", "#info-response");
    serve([request({})], null);
    renderWith(<ApplicantInfoResponse applicationId="a1" />);

    const field = await screen.findByLabelText("Ваш ответ");
    expect(document.activeElement).toBe(field);
    window.history.replaceState(null, "", "/");
  });

  it("keeps a link to the answer at hand while the form is off screen", async () => {
    let report: (visible: boolean) => void = () => undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          report = (visible) => {
            callback([{ isIntersecting: visible }]);
          };
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    serve([request({})], null);
    renderWith(<ApplicantInfoResponse applicationId="a1" />);
    await screen.findByLabelText("Ваш ответ");

    act(() => {
      report(false);
    });
    expect(screen.getByRole("link", { name: "Ответить" }).getAttribute("href")).toBe(
      "#info-response",
    );
    act(() => {
      report(true);
    });
    expect(screen.queryByRole("link", { name: "Ответить" })).toBeNull();
  });
});
