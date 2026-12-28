import messages from "@messages/ru.json";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeSwitch } from "./theme-switch";

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.cookie = "theme=; path=/; max-age=0";
});

describe("ThemeSwitch", () => {
  it("switches to the dark theme and back to the system one", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <ThemeSwitch />
      </NextIntlClientProvider>,
    );

    fireEvent.keyDown(screen.getByRole("button", { name: "Тема: Как в системе" }), {
      key: "Enter",
    });
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Тёмная" }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.cookie).toContain("theme=dark");
    const trigger = await screen.findByRole("button", { name: "Тема: Тёмная" });

    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    fireEvent.keyDown(trigger, { key: "Enter" });
    const system = await screen.findByRole("menuitemcheckbox", { name: "Как в системе" });
    expect(
      screen.getByRole("menuitemcheckbox", { name: "Тёмная" }).getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(system);

    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
});
