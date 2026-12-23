import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { CurrentStage } from "@/entities/application";
import { StatusTimeline } from "./status-timeline";

function renderTimeline(stage: CurrentStage | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(
    ["applications", "history", "a1"],
    [
      {
        transition_code: "T03",
        from_status: "prescreening",
        to_status: "in_review",
        actor_role: "system",
        comment: null,
        created_at: "2026-12-01T09:00:00Z",
      },
    ],
  );
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={client}>
        <StatusTimeline applicationId="a1" stage={stage} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("StatusTimeline", () => {
  it("names the current stage without terms", () => {
    renderTimeline({
      code: null,
      name: "Концепция",
      position: 2,
      total: 4,
      due_at: null,
      is_overdue: null,
      is_paused: null,
    });

    expect(screen.getByText("Этап 2 из 4: Концепция")).toBeTruthy();
  });

  it("shows no stage line without a stage", () => {
    renderTimeline(null);

    expect(screen.queryByText(/^Этап /)).toBeNull();
  });
});
