import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppFooter } from "./app-footer";

describe("AppFooter", () => {
  it("shows the prototype disclaimer", () => {
    render(<AppFooter />);

    expect(screen.getByRole("contentinfo").textContent).toContain(
      "Прототип, не официальный сервис фонда.",
    );
  });
});
