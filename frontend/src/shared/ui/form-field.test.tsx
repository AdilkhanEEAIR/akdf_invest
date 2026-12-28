import messages from "@messages/ru.json";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { InputField } from "./fields";
import { Form } from "./form";
import { FormError, FormField, fieldA11yProps } from "./form-field";
import { Input } from "./input";

function renderRu(children: ReactNode) {
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      {children}
    </NextIntlClientProvider>,
  );
}

function leaveUnfinished(field: HTMLElement) {
  Object.defineProperty(field, "validity", {
    configurable: true,
    value: { valid: false, badInput: true },
  });
}

describe("FormField", () => {
  it("links the label, the input and the error message", () => {
    renderRu(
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
    renderRu(
      <FormField id="name" label="Имя">
        <Input {...fieldA11yProps("name", undefined)} />
      </FormField>,
    );

    const input = screen.getByLabelText("Имя");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });

  it("warns about unfinished time while it is being typed", () => {
    renderRu(<InputField id="time" type="time" label="Время" hint="Бишкек" onValue={vi.fn()} />);
    const input = screen.getByLabelText("Время");

    leaveUnfinished(input);
    fireEvent.keyUp(input, { key: "5" });

    expect(screen.getByRole("alert").textContent).toContain("часы и минуты");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("time-hint time-error");

    Reflect.deleteProperty(input, "validity");
    fireEvent.change(input, { target: { value: "10:30" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("names the earliest allowed date", () => {
    renderRu(<InputField id="day" type="date" min="2026-12-28" label="Дата" onValue={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Дата"), { target: { value: "2026-12-01" } });

    expect(screen.getByRole("alert").textContent).toContain("Не раньше: 28 декабря 2026");
  });
});

describe("Form", () => {
  it("shows its own message for an empty required field and does not send", () => {
    const send = vi.fn();
    renderRu(
      <Form onSubmit={send}>
        <InputField id="place" required label="Место" onValue={vi.fn()} />
        <button type="submit">Сохранить</button>
      </Form>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Заполните поле");
    expect(document.activeElement).toBe(screen.getByLabelText("Место"));
  });

  it("stops only on unfinished values when the form checks itself", () => {
    const send = vi.fn((event: { preventDefault: () => void }) => {
      event.preventDefault();
    });
    renderRu(
      <Form own onSubmit={send}>
        <InputField id="day" type="date" required label="Дата" onValue={vi.fn()} />
        <button type="submit">Сохранить</button>
      </Form>,
    );
    const save = screen.getByRole("button", { name: "Сохранить" });

    fireEvent.click(save);
    expect(send).toHaveBeenCalledTimes(1);

    leaveUnfinished(screen.getByLabelText("Дата"));
    fireEvent.click(save);
    expect(send).toHaveBeenCalledTimes(1);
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
