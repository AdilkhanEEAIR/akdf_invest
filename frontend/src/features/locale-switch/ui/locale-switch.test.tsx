import messages from "@messages/ky.json";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LocaleSwitch } from "./locale-switch";

vi.mock(import("next/navigation"), async (importOriginal) => ({
  ...(await importOriginal()),
  usePathname: () => "/ky",
}));

describe("LocaleSwitch", () => {
  it("shows the current language and links to every locale in the dropdown", async () => {
    render(
      <NextIntlClientProvider locale="ky" messages={messages}>
        <LocaleSwitch />
      </NextIntlClientProvider>,
    );

    const trigger = screen.getByRole("button", { name: "KY, интерфейстин тили: Кыргызча" });
    expect(trigger.textContent).toContain("ky");

    fireEvent.keyDown(trigger, { key: "Enter" });
    const items = await screen.findAllByRole("menuitem");

    expect(items.map((item) => item.getAttribute("href"))).toEqual(["/ru", "/ky", "/en"]);
    expect(screen.getByRole("menuitem", { name: "Кыргызча" }).getAttribute("aria-current")).toBe(
      "true",
    );
    expect(
      screen.getByRole("menuitem", { name: "Русский" }).getAttribute("aria-current"),
    ).toBeNull();
  });
});
