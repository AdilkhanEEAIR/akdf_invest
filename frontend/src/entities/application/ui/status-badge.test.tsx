import messages from "@messages/ru.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("names the status and exposes it as data for styling and tests", () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <StatusBadge status="info_requested" />
      </NextIntlClientProvider>,
    );

    const badge = screen.getByText(messages.entities.application.status.info_requested);
    expect(badge.getAttribute("data-status")).toBe("info_requested");
  });
});
