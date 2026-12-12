import messages from "@messages/en.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/entities/application";
import type { StepChanges } from "../model/use-application-save";
import { ProjectStep } from "./project-step";

const fetchMock = vi.fn<typeof fetch>();
const autosave = vi.fn();

const sectors = {
  items: [
    {
      id: "s-tourism",
      code: "tourism",
      name_ru: "Туризм",
      name_ky: "Туризм",
      name_en: "Tourism",
      is_active: true,
      is_priority: true,
    },
    {
      id: "s-agro",
      code: "agro_industry",
      name_ru: "Агропромышленный комплекс",
      name_ky: "Агроөнөр жай комплекси",
      name_en: "Agro-industry",
      is_active: true,
      is_priority: true,
    },
  ],
};

const regions = {
  items: [
    {
      id: "r-naryn",
      code: "naryn",
      name_ru: "Нарынская область",
      name_ky: "Нарын облусу",
      name_en: "Naryn Region",
      latitude: 41.43,
      longitude: 75.99,
      is_active: true,
    },
  ],
};

const application: Application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "project",
  version: 3,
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
  created_at: "2026-12-12T10:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function renderStep(onSubmit = vi.fn(() => Promise.resolve(application))) {
  const saver = { save: onSubmit, autosave, registerPending: vi.fn(), isPending: false };
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ProjectStep application={application} saver={saver} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return onSubmit;
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValidProject(description: string) {
  fill("Project title", "Fruit processing plant");
  fill("Sector", "s-agro");
  fill("Region of implementation", "r-naryn");
  fill("Project description", description);
  fill("Goals and expected results", "Create jobs and grow the export of the region's produce.");
  fill("New jobs", "40");
  fill("Planned start date", "2099-03-01");
  fill("Implementation period, months", "24");
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) =>
    Promise.resolve(
      Response.json(urlOf(input).endsWith("/references/sectors") ? sectors : regions),
    ),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  autosave.mockReset();
  vi.unstubAllGlobals();
});

describe("ProjectStep", () => {
  it("lists sectors in the interface language, sorted", async () => {
    renderStep();

    const sector = await screen.findByLabelText<HTMLSelectElement>("Sector");
    expect(Array.from(sector.options, (option) => option.textContent)).toEqual([
      "Choose from the list",
      "Agro-industry",
      "Tourism",
    ]);
  });

  it("does not move on with a short description", async () => {
    const onSubmit = renderStep();
    await screen.findByLabelText("Sector");

    fillValidProject("Too short");
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    expect(await screen.findByText("200 to 5000 characters")).toBeTruthy();
    expect(screen.getByText("Characters: 9, at least 200 needed")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("saves the project and asks for the finance step", async () => {
    const onSubmit = renderStep();
    await screen.findByLabelText("Sector");

    fillValidProject("A small plant that dries and freezes local fruit and berries. ".repeat(4));
    for (const radio of screen.getAllByRole("radio", { name: "No" })) {
      fireEvent.click(radio);
    }
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        current_step: "finance",
        sector_id: "s-agro",
        new_jobs_count: 40,
        prohibited_flags: {
          defense_dual_use: false,
          gambling: false,
          forced_or_child_labor: false,
          political_parties: false,
        },
      }),
    );
  });

  it("autosaves a short title after a pause and hands pending changes to navigation", async () => {
    const registerPending = vi.fn<(collect: (() => StepChanges) | null) => void>();
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <ProjectStep
            application={application}
            saver={{
              save: vi.fn(() => Promise.resolve(application)),
              autosave,
              registerPending,
              isPending: false,
            }}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    await screen.findByLabelText("Sector");

    fill("Project title", "Cafe");
    fill("New jobs", "-5");

    expect(autosave).not.toHaveBeenCalled();
    await waitFor(
      () => {
        expect(autosave).toHaveBeenCalledWith({ title: "Cafe" });
      },
      { timeout: 3000 },
    );
    expect(registerPending.mock.calls.at(-1)?.[0]?.()).toEqual({ title: "Cafe" });
  });
});
