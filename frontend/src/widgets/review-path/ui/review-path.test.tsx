import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { Stages } from "@/entities/application";
import { ReviewPath, stepsOf } from "./review-path";

const route = [
  { code: "screening", name: "Первичный отбор", status: "in_review", working_days: 5 },
  { code: "concept", name: "Концепция", status: "in_review", working_days: 10 },
  { code: "appraisal", name: "Экспертиза", status: "in_review", working_days: 20 },
  { code: "committee", name: "Комитет", status: "committee", working_days: 5 },
] satisfies Stages["route"];

function record(code: string, position: number, extra: Partial<Stages["items"][number]> = {}) {
  return {
    position,
    code,
    name: route.find((stage) => stage.code === code)?.name ?? code,
    started_at: "2026-12-01T05:00:00Z",
    due_at: "2026-12-08T17:59:59Z",
    finished_at: null,
    paused_at: null,
    paused_working_days: 0,
    outcome: null,
    note: null,
    is_overdue: false,
    ...extra,
  } satisfies Stages["items"][number];
}

function current(code: string, extra: Partial<NonNullable<Stages["current"]>> = {}) {
  const position = route.findIndex((stage) => stage.code === code) + 1;
  return {
    code,
    name: route[position - 1]?.name ?? code,
    position,
    total: route.length,
    started_at: null,
    due_at: "2026-12-08T17:59:59Z",
    is_overdue: false,
    is_paused: false,
    ...extra,
  };
}

describe("stepsOf", () => {
  it("marks passed, current and future stages", () => {
    const stages = {
      route,
      items: [
        record("screening", 1, { finished_at: "2026-12-03T06:00:00Z", outcome: "passed" }),
        record("concept", 2),
      ],
      current: current("concept"),
    } satisfies Stages;

    expect(stepsOf(stages).map((step) => step.state)).toEqual([
      "passed",
      "current",
      "future",
      "future",
    ]);
  });

  it("shows a paused stage and an overdue stage", () => {
    const paused = {
      route,
      items: [record("screening", 1, { paused_at: "2026-12-02T06:00:00Z" })],
      current: current("screening", { is_paused: true }),
    } satisfies Stages;
    const overdue = {
      route,
      items: [record("screening", 1, { is_overdue: true })],
      current: current("screening", { is_overdue: true }),
    } satisfies Stages;

    expect(stepsOf(paused)[0]?.state).toBe("paused");
    expect(stepsOf(overdue)[0]?.state).toBe("overdue");
  });

  it("closes the path after the decision", () => {
    const stages = {
      route,
      items: [
        record("screening", 1, { finished_at: "2026-12-03T06:00:00Z", outcome: "passed" }),
        record("concept", 2, { finished_at: "2026-12-04T06:00:00Z", outcome: "passed" }),
        record("appraisal", 3, { finished_at: "2026-12-05T06:00:00Z", outcome: "passed" }),
        record("committee", 4, { finished_at: "2026-12-06T06:00:00Z", outcome: "closed" }),
      ],
      current: null,
    } satisfies Stages;

    expect(stepsOf(stages).map((step) => step.state)).toEqual([
      "passed",
      "passed",
      "passed",
      "closed",
    ]);
  });
});

describe("ReviewPath", () => {
  it("names the state of every stage in words", () => {
    const client = new QueryClient();
    client.setQueryData(["applications", "stages", "a1"], {
      route,
      items: [
        record("screening", 1, { finished_at: "2026-12-03T06:00:00Z", outcome: "passed" }),
        record("concept", 2, { paused_at: "2026-12-04T06:00:00Z" }),
      ],
      current: current("concept", { is_paused: true }),
    } satisfies Stages);
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={client}>
          <ReviewPath applicationId="a1" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const steps = screen.getAllByRole("listitem");
    expect(steps.map((step) => step.getAttribute("data-state"))).toEqual([
      "passed",
      "paused",
      "future",
      "future",
    ]);
    expect(steps[1]?.querySelector("[aria-current=step]")?.textContent).toContain("Концепция");
    expect(steps[1]?.textContent).toBe("Концепция, на паузе");
    expect(steps[3]?.textContent).toContain("Впереди");
  });

  it("opens the dates and the last return on request", () => {
    const client = new QueryClient();
    client.setQueryData(["applications", "stages", "a1"], {
      route,
      items: [
        record("screening", 1, { finished_at: "2026-12-03T06:00:00Z", outcome: "passed" }),
        record("concept", 2, {
          finished_at: "2026-12-04T06:00:00Z",
          outcome: "returned",
          note: "Нужен договор аренды",
        }),
        record("screening", 3),
      ],
      current: current("screening"),
    } satisfies Stages);
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={client}>
          <ReviewPath applicationId="a1" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const toggle = screen.getByRole("button", { name: "Подробнее" });
    const note = screen.getByText("Последний возврат с этапа «Концепция»: Нужен договор аренды");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(note.closest("[hidden]")).toBeTruthy();

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(note.closest("[hidden]")).toBeNull();
    expect(screen.getByText("Впереди · 20 рабочих дней")).toBeTruthy();
  });
});
