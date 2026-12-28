import messages from "@messages/ru.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { CurrentStage } from "../model/schema";
import { StageProgress } from "./stage-progress";

const stage = {
  code: null,
  name: "Концепция",
  position: 2,
  total: 4,
  steps: [],
  started_at: null,
  due_at: null,
  is_overdue: null,
  is_paused: null,
} satisfies CurrentStage;

function renderStage(extra: Partial<CurrentStage> = {}) {
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <StageProgress stage={{ ...stage, ...extra }} />
    </NextIntlClientProvider>,
  );
}

describe("StageProgress", () => {
  it("names the stage and marks the reached segments", () => {
    const { container } = renderStage();

    expect(screen.getByText("Этап 2 из 4: Концепция")).toBeTruthy();
    expect(container.querySelectorAll("[data-step=done]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-step=current]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-step=ahead]")).toHaveLength(2);
  });

  it("says in words that the stage is due, overdue or paused", () => {
    const due_at = "2026-12-08T09:00:00Z";
    renderStage({ due_at });
    renderStage({ due_at, is_overdue: true });
    renderStage({ due_at, is_paused: true });

    expect(screen.getByText("Этап 2 из 4: Концепция, до 8 дек.")).toBeTruthy();
    expect(screen.getByText("Этап 2 из 4: Концепция, срок был 8 дек.")).toBeTruthy();
    expect(screen.getByText("Этап 2 из 4: Концепция, на паузе")).toBeTruthy();
  });
});
