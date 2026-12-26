import messages from "@messages/ru.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { Application } from "@/entities/application";
import { ApplicationFormData } from "./application-form-data";

const application: Application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  assigned_analyst_id: null,
  title: "Переработка плодов",
  sector_id: "s1",
  project_region_id: "r1",
  description: null,
  goals: null,
  new_jobs_count: 40,
  planned_start_date: "2027-03-01",
  implementation_months: 24,
  prohibited_flags: null,
  financing_type: "equity",
  total_project_cost: null,
  requested_amount: null,
  own_contribution: null,
  other_financing: 0,
  investment_term_months: null,
  current_annual_revenue: null,
  projected_annual_revenue: null,
  projected_annual_net_profit: null,
  payback_months: null,
  exit_strategy: "founders_buyback",
  exit_strategy_note: null,
  submitted_at: null,
  decision_due_at: null,
  withdrawal_reason: null,
  company_snapshot: { legal_name: "ОсОО «Ала-Тоо Агро»", registration_date: "2018-03-01" },
  created_at: "2026-12-12T10:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

describe("ApplicationFormData", () => {
  it("shows words and dates instead of stored codes", () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <ApplicationFormData application={application} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText("Участие в капитале")).toBeTruthy();
    expect(screen.getByText("Выкуп доли учредителями")).toBeTruthy();
    expect(screen.getByText("1 марта 2018 г.")).toBeTruthy();
  });
});
