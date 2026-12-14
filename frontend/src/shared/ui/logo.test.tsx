import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./logo";

describe("Logo", () => {
  it("shows the colour logo with an adaptive one-colour copy on light surfaces", () => {
    const { container } = render(<Logo />);

    expect(container.querySelector("[data-logo-color]")).not.toBeNull();
    expect(container.querySelector('[data-logo-mono="adaptive"]')).not.toBeNull();
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("uses only the one-colour copy on dark surfaces and names itself when labelled", () => {
    const { container } = render(<Logo tone="inverse" label="Фонд" />);

    expect(screen.getByRole("img", { name: "Фонд" })).toBeTruthy();
    expect(container.querySelector("[data-logo-color]")).toBeNull();
    expect(container.querySelector('[data-logo-mono="always"]')).not.toBeNull();
  });
});
