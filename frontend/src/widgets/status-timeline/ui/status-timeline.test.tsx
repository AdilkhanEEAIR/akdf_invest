import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { StatusTimeline } from "./status-timeline";

function renderTimeline() {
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
        <StatusTimeline applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("StatusTimeline", () => {
  it("shows the last status, its author and marks it as current", () => {
    renderTimeline();

    const entry = screen.getByRole("listitem");
    expect(entry.textContent).toContain("На рассмотрении");
    expect(entry.textContent).toContain("Система");
    expect(entry.getAttribute("data-current")).toBe("true");
  });
});
