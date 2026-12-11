import messages from "@messages/en.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppFooter } from "./app-footer";

describe("AppFooter", () => {
  it("shows the prototype disclaimer in the current locale", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AppFooter />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("contentinfo").textContent).toContain(
      "A prototype, not an official service of the fund.",
    );
  });
});
