import messages from "@messages/ky.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LocaleSwitch } from "./locale-switch";

vi.mock(import("next/navigation"), async (importOriginal) => ({
  ...(await importOriginal()),
  usePathname: () => "/ky",
}));

describe("LocaleSwitch", () => {
  it("links to every locale and marks the current one", () => {
    render(
      <NextIntlClientProvider locale="ky" messages={messages}>
        <LocaleSwitch />
      </NextIntlClientProvider>,
    );

    const navigation = screen.getByRole("navigation", { name: "Интерфейстин тили" });
    const links = screen.getAllByRole("link");

    expect(navigation).toBeTruthy();
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/ru", "/ky", "/en"]);
    expect(screen.getByRole("link", { name: "Кыргызча" }).getAttribute("aria-current")).toBe(
      "true",
    );
    expect(screen.getByRole("link", { name: "Русский" }).getAttribute("aria-current")).toBeNull();
  });
});
