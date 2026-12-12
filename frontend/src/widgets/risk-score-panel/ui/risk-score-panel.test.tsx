import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RiskScorePanel } from "./risk-score-panel";

const fetchMock = vi.fn<typeof fetch>();
let score: unknown = null;
let model: unknown = null;
let jobStatus = "queued";
const calls: string[] = [];

const scoreBody = (id: string, value: number) => ({
  id,
  application_id: "a1",
  score: value,
  band: value < 0.33 ? "low" : value < 0.66 ? "medium" : "high",
  base_value: -1.2,
  contributions: [
    { feature: "fund_share", value: 0.6, contribution: 1.1 },
    { feature: "own_contribution_share", value: 0.4, contribution: -0.3 },
    { feature: "sector", value: "energy", contribution: -0.2 },
    { feature: "is_priority_sector", value: 1, contribution: -0.1 },
  ],
  features: { fund_share: 0.6 },
  model_version: "risk-v1",
  created_at: "2026-12-12T10:00:00Z",
});

const modelBody = {
  version: "risk-v1",
  algorithm: "logistic_regression",
  metrics: { roc_auc: 0.885 },
  feature_names: ["fund_share"],
  dataset_meta: { rows: 5000 },
  limitations: ["Synthetic data"],
  created_at: "2026-12-12T09:00:00Z",
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function json(body: unknown, status = 200): Promise<Response> {
  if (body === null) {
    return Promise.resolve(
      Response.json(
        { error: { code: "resource.not_found", message: "нет", request_id: "r" } },
        { status: 404 },
      ),
    );
  }
  return Promise.resolve(Response.json(body, { status }));
}

class Observer {
  observe() {
    return undefined;
  }
  unobserve() {
    return undefined;
  }
  disconnect() {
    return undefined;
  }
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("ResizeObserver", Observer);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    calls.push(`${init?.method ?? "GET"} ${url}`);
    if (url.endsWith("/risk-score") && init?.method === "POST") {
      return json({ job_id: "j1" }, 202);
    }
    if (url.endsWith("/risk-score")) {
      return json(score);
    }
    if (url.endsWith("/risk-model")) {
      return json(model);
    }
    if (url.endsWith("/jobs/j1")) {
      return json({
        id: "j1",
        kind: "scoring.score_application",
        status: jobStatus,
        attempts: 1,
        error_code: null,
        finished_at: null,
      });
    }
    return json({
      items: [
        {
          id: "s1",
          code: "energy",
          name_ru: "Энергетика",
          name_ky: "Энергетика",
          name_en: "Energy",
          is_active: true,
          is_priority: true,
        },
      ],
    });
  });
});

afterEach(() => {
  fetchMock.mockReset();
  calls.length = 0;
  score = null;
  model = null;
  jobStatus = "queued";
  vi.unstubAllGlobals();
});

function renderPanel(canRecalculate = true) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <RiskScorePanel applicationId="a1" canRecalculate={canRecalculate} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("RiskScorePanel", () => {
  it("shows the score as a hint with the contribution of every feature", async () => {
    score = scoreBody("r1", 0.72);
    model = modelBody;
    renderPanel(false);

    const status = (await screen.findByText("72%")).closest("[role=status]");
    expect(status?.textContent).toContain("Высокий риск");
    expect(screen.getByText(/подсказка для аналитика, а не вердикт/)).toBeTruthy();
    const items = within(screen.getByRole("list", { name: "Вклад признаков" })).getAllByRole(
      "listitem",
    );
    expect(items[0]?.textContent).toBe("Доля фонда: 60%повышает на 1,1");
    expect(items[1]?.textContent).toBe("Доля собственного вклада: 40%снижает на 0,3");
    expect(await within(items[2] ?? document.body).findByText("Отрасль: Энергетика")).toBeTruthy();
    expect(items[3]?.textContent).toContain("Приоритетная отрасль: да");
    expect(
      screen.getByText(/^Модель risk-v1, базовое значение .1,2 в логитах, ROC-AUC 0,89$/),
    ).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("recalculates through a background job and reloads the score", async () => {
    score = scoreBody("r1", 0.2);
    model = modelBody;
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Пересчитать оценку" }));
    expect(await screen.findByRole("button", { name: "Пересчёт…" })).toBeTruthy();
    score = scoreBody("r2", 0.5);
    jobStatus = "succeeded";

    await waitFor(
      () => {
        expect(screen.getByRole("status").textContent).toContain("Средний риск");
      },
      { timeout: 4000 },
    );
    expect(calls).toContain("POST /api/v1/applications/a1/risk-score");
  });

  it("explains how to train a missing model", async () => {
    renderPanel();

    expect(await screen.findByText("Модель риска ещё не обучена")).toBeTruthy();
    expect(screen.getByText("uv run python -m app.cli train-risk-model")).toBeTruthy();
  });
});
