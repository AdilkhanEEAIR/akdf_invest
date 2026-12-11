import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormError, FormField, fieldA11yProps } from "./form-field";
import { Input } from "./input";

describe("FormField", () => {
  it("links the label, the input and the error message", () => {
    render(
      <FormField id="email" label="Email" error="Неверный формат">
        <Input {...fieldA11yProps("email", "Неверный формат")} />
      </FormField>,
    );

    const input = screen.getByLabelText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("email-error");
    expect(document.getElementById("email-error")?.textContent).toBe("Неверный формат");
  });

  it("marks a valid field as valid without a description", () => {
    render(
      <FormField id="name" label="Имя">
        <Input {...fieldA11yProps("name", undefined)} />
      </FormField>,
    );

    const input = screen.getByLabelText("Имя");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("FormError", () => {
  it("renders an alert only when there is a message", () => {
    const { rerender } = render(<FormError message={undefined} />);
    expect(screen.queryByRole("alert")).toBeNull();

    rerender(<FormError message="Неверный email или пароль" />);
    expect(screen.getByRole("alert").textContent).toBe("Неверный email или пароль");
  });
});
