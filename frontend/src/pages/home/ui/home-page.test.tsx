import messages from "@messages/ru.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { HomePage } from "./home-page";

describe("HomePage", () => {
  it("shows the project name, the steps and the prototype disclaimer", () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <HomePage />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("AKDF Invest");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByText("Прототип, не официальный сервис фонда.")).toBeTruthy();
  });
});
