import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomePage } from "./home-page";

describe("HomePage", () => {
  it("shows the project name and the prototype disclaimer", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("AKDF Invest");
    expect(screen.getByText("Прототип, не официальный сервис фонда.")).toBeTruthy();
  });
});
