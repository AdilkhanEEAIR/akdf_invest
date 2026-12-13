import messages from "@messages/ky.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { NotFoundPage } from "./not-found-page";

describe("NotFoundPage", () => {
  it("explains the missing page and leads home in the current language", () => {
    render(
      <NextIntlClientProvider locale="ky" messages={messages}>
        <NotFoundPage />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      messages.pages["not-found"].title,
    );
    expect(
      screen.getByRole("link", { name: messages.pages["not-found"].home }).getAttribute("href"),
    ).toBe("/ky");
  });
});
