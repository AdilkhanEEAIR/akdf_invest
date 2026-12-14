import messages from "@messages/ru.json";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import { a11yDefaults, applyA11y } from "@/shared/lib";
import { A11yMenu } from "./a11y-menu";

afterEach(() => {
  applyA11y(null);
});

function renderMenu() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <A11yMenu />
    </NextIntlClientProvider>,
  );
}

describe("A11yMenu", () => {
  it("changes the whole site from the header dropdown and returns it to normal", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: "Настройки для слабовидящих" });
    expect(trigger.hasAttribute("data-active")).toBe(false);

    fireEvent.click(trigger);
    const panel = await screen.findByRole("dialog", { name: "Версия для слабовидящих" });
    const sizes = within(panel).getByRole("radiogroup", { name: "Размер шрифта" });
    expect(within(sizes).getByRole("radio", { name: "100%" })).toHaveProperty("checked", true);

    fireEvent.click(within(sizes).getByRole("radio", { name: "150%" }));
    fireEvent.click(within(panel).getByRole("radio", { name: "Белым по чёрному" }));

    expect(document.documentElement.getAttribute("data-a11y-size")).toBe("150");
    expect(document.documentElement.getAttribute("data-a11y-scheme")).toBe("wb");
    expect(document.documentElement.hasAttribute("data-a11y-motion")).toBe(false);
    expect(trigger.getAttribute("data-active")).toBe("true");

    fireEvent.click(within(panel).getByRole("radio", { name: "Обычные цвета" }));
    expect(document.documentElement.hasAttribute("data-a11y-scheme")).toBe(false);

    fireEvent.click(within(panel).getByRole("button", { name: "Обычная версия" }));
    expect(document.documentElement.hasAttribute("data-a11y-size")).toBe(false);
    expect(trigger.hasAttribute("data-active")).toBe(false);
  });

  it("shows the saved settings when the page opens", async () => {
    applyA11y({ ...a11yDefaults, font: "serif" });
    renderMenu();

    fireEvent.click(screen.getByRole("button", { name: "Настройки для слабовидящих" }));
    const panel = await screen.findByRole("dialog", { name: "Версия для слабовидящих" });

    expect(within(panel).getByRole("radio", { name: "С засечками" })).toHaveProperty(
      "checked",
      true,
    );
  });
});
