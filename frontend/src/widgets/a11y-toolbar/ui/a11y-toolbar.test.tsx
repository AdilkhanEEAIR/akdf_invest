import messages from "@messages/ru.json";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import { A11yButton } from "@/features/a11y-mode";
import { applyA11y } from "@/shared/lib";
import { A11yToolbar } from "./a11y-toolbar";

afterEach(() => {
  applyA11y(null);
});

function renderMode() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <A11yToolbar initial={null} />
      <A11yButton />
    </NextIntlClientProvider>,
  );
}

describe("A11yToolbar", () => {
  it("turns the mode on, changes a setting and returns to the standard version", async () => {
    renderMode();
    expect(screen.queryByRole("region", { name: "Версия для слабовидящих" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Для слабовидящих" }));

    const panel = await screen.findByRole("region", { name: "Версия для слабовидящих" });
    expect(document.documentElement.getAttribute("data-a11y-size")).toBe("150");
    expect(screen.queryByRole("button", { name: "Для слабовидящих" })).toBeNull();

    const schemes = within(panel).getByRole("radiogroup", { name: "Цветовая схема" });
    fireEvent.click(within(schemes).getByRole("radio", { name: "Белым по чёрному" }));
    expect(document.documentElement.getAttribute("data-a11y-scheme")).toBe("wb");

    fireEvent.click(within(panel).getByRole("radio", { name: "Выключена" }));
    expect(document.documentElement.getAttribute("data-a11y-motion")).toBe("off");

    fireEvent.click(within(panel).getByRole("button", { name: "Сбросить" }));
    expect(document.documentElement.getAttribute("data-a11y-scheme")).toBe("bw");

    fireEvent.click(within(panel).getByRole("button", { name: "Обычная версия" }));
    expect(document.documentElement.hasAttribute("data-a11y-size")).toBe(false);
    expect(await screen.findByRole("button", { name: "Для слабовидящих" })).toBeTruthy();
  });
});
