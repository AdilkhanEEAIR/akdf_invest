import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applicationKeys, type Application } from "@/entities/application";
import { ReviewStep } from "./review-step";

const fetchMock = vi.fn<typeof fetch>();

const application: Application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "review",
  version: 7,
  organization_id: "o1",
  title: "Малая ГЭС",
  sector_id: "s-energy",
  project_region_id: "r-naryn",
  description: "Станция на горной реке даёт области собственную электроэнергию. ".repeat(4),
  goals: "Дать области собственную электроэнергию и новые рабочие места.",
  new_jobs_count: 25,
  planned_start_date: "2099-06-01",
  implementation_months: 30,
  prohibited_flags: {
    defense_dual_use: false,
    gambling: false,
    forced_or_child_labor: false,
    political_parties: false,
  },
  financing_type: "equity",
  total_project_cost: 2_000_000,
  requested_amount: 1_200_000,
  own_contribution: 800_000,
  other_financing: 0,
  investment_term_months: 96,
  current_annual_revenue: 0,
  projected_annual_revenue: 500_000,
  projected_annual_net_profit: 120_000,
  payback_months: 72,
  exit_strategy: "strategic_sale",
  exit_strategy_note: null,
  submitted_at: null,
  decision_due_at: null,
  withdrawal_reason: null,
  created_at: "2026-12-12T10:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

const names = (ru: string) => ({ name_ru: ru, name_ky: ru, name_en: ru, is_active: true });

function file(code: string, name: string, filename: string | null) {
  return {
    id: code,
    requirement: {
      code,
      group_code: "business_plan",
      name,
      hint: null,
      required_for: "submission",
      extensions: ["pdf", "xlsx"],
      kind: "business_plan",
    },
    status: "received",
    note: null,
    reviewed_at: null,
    versions: filename
      ? [
          {
            id: `${code}-1`,
            application_id: "a1",
            kind: "business_plan",
            original_filename: filename,
            mime_type: "application/pdf",
            size_bytes: 10,
            text_status: "extracted",
            text_error: null,
            page_count: 1,
            created_at: "2026-12-12T10:00:00Z",
            version_no: 1,
          },
        ]
      : [],
  };
}

const responses: Record<string, unknown> = {
  "/organizations/me": {
    id: "o1",
    legal_name: "ОсОО «Нарын Энерджи»",
    legal_form: "llc",
    inn: "11112222333344",
    registration_date: "2018-05-01",
    country_code: "KG",
    region_id: "r-naryn",
    address: "Нарын, ул. Ленина, 1",
    director_full_name: "Тестов Директор",
    contact_phone: "+996700111222",
    contact_email: "office@example.test",
    employees_count: 12,
    website: null,
    founders: [{ full_name: "Тестов Директор", share_percent: 100, is_beneficiary: true }],
    managers: [{ full_name: "Тестов Директор", position: null }],
    accounts: [],
  },
  "/references/sectors": {
    items: [{ id: "s-energy", code: "energy", is_priority: true, ...names("Энергетика") }],
  },
  "/references/regions": {
    items: [
      { id: "r-naryn", code: "naryn", latitude: 41, longitude: 76, ...names("Нарынская область") },
    ],
  },
  "/document-items": {
    items: [
      file("plan", "Бизнес-план", "plan.pdf"),
      file("model", "Финансовая модель", "model.xlsx"),
    ],
    ready: { accepted: 0, required: 2 },
  },
  "/precheck": {
    overall: "not_eligible",
    results: [
      {
        code: "R-003",
        status: "fail",
        severity: "blocking",
        actual: 60,
        threshold: 49,
        unit: "percent",
        explanation: "Доля фонда 60% превышает предел 49%",
      },
    ],
  },
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function serve(submit: Response) {
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.endsWith("/submit")) {
      return Promise.resolve(submit);
    }
    const key = Object.keys(responses).find((path) => url.split("?")[0]?.endsWith(path));
    return Promise.resolve(Response.json(key ? responses[key] : null));
  });
}

function renderStep(onEdit = vi.fn(), shown: Application = application, area?: "analyst") {
  const queryClient = new QueryClient();
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <ReviewStep
          application={shown}
          {...(area ? { area } : {})}
          onEdit={onEdit}
          renderRuleResults={(evaluation) => <p>Итог: {evaluation.overall}</p>}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return { onEdit, queryClient };
}

const completeFiles = responses["/document-items"];

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  responses["/document-items"] = completeFiles;
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ReviewStep", () => {
  it("summarises the steps and shows the preliminary rule check", async () => {
    serve(Response.json(application));
    const { onEdit } = renderStep();

    expect(await screen.findByText("ОсОО «Нарын Энерджи»")).toBeTruthy();
    expect(screen.getByText("Энергетика")).toBeTruthy();
    expect(screen.getByText("60%")).toBeTruthy();
    expect(screen.getByText("1 июня 2099 г.")).toBeTruthy();
    expect(await screen.findByText("model.xlsx")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Документы" })).toBeTruthy();
    expect(await screen.findByText("Итог: not_eligible")).toBeTruthy();
    expect(screen.getByText(/Есть невыполненные правила/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Изменить: Финансы" }));
    expect(onEdit).toHaveBeenCalledWith("finance");
  });

  it("asks for the paper consent when the fund enters the application", async () => {
    const consent = file("paper_consent", "Скан согласия", null);
    responses["/applications/a1/company"] = responses["/organizations/me"];
    responses["/document-items"] = { items: [consent], ready: { accepted: 0, required: 1 } };
    serve(Response.json(application));
    renderStep(vi.fn(), { ...application, source: "walk_in" }, "analyst");

    expect(await screen.findByText(/приложите скан в документах/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("/applications/a1/company")),
    ).toBe(true);
  });

  it("lists what is left and holds the submission until it is done", async () => {
    responses["/document-items"] = {
      items: [file("plan", "Бизнес-план", "plan.pdf"), file("model", "Финансовая модель", null)],
      ready: { accepted: 0, required: 2 },
    };
    serve(Response.json(application));
    const { onEdit } = renderStep(vi.fn(), { ...application, payback_months: null });

    expect(await screen.findByText("Документы: нет файлов «Финансовая модель»")).toBeTruthy();
    expect(screen.getByText("Финансы: заполнены не все поля")).toBeTruthy();
    expect(screen.queryByText(/^Проект: /)).toBeNull();
    const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Отправить заявку" });
    expect(submit.disabled).toBe(true);
    expect(submit.getAttribute("aria-describedby")).toBe("review-missing");
    fireEvent.click(screen.getByRole("button", { name: "Исправить: Документы" }));
    expect(onEdit).toHaveBeenCalledWith("documents");
    expect(fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("/submit"))).toBe(false);
  });

  it("explains a refused submission and points to the step to fix", async () => {
    serve(
      Response.json(
        {
          error: {
            code: "application.incomplete",
            message: "Заявка не готова к этому действию: заполните недостающие данные",
            details: [
              { field: "payback_months", code: "required", message: "required" },
              { field: "consent_accepted", code: "required", message: "required" },
            ],
          },
        },
        { status: 422 },
      ),
    );
    const { onEdit } = renderStep();

    fireEvent.click(await screen.findByRole("button", { name: "Отправить заявку" }));

    expect(await screen.findByText(/Заявка не готова к этому действию/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Исправить: Финансы" }));
    expect(onEdit).toHaveBeenCalledWith("finance");
    expect(screen.getByRole("checkbox").getAttribute("aria-invalid")).toBe("true");
  });

  it("submits with the consent and stores the submitted application", async () => {
    serve(Response.json({ ...application, status: "in_review", number: "APP-000001", version: 8 }));
    const { queryClient } = renderStep();

    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Отправить заявку" }));

    await waitFor(() => {
      expect(queryClient.getQueryData<Application>(applicationKeys.detail("a1"))?.number).toBe(
        "APP-000001",
      );
    });
    const call = fetchMock.mock.calls.find(([input]) => urlOf(input).endsWith("/submit"));
    expect(call?.[1]?.body).toBe(JSON.stringify({ consent_accepted: true }));
  });
});
