import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, parseTheme, readThemeCookie, themeAttribute } from "./theme";

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.cookie = "theme=; path=/; max-age=0";
});

describe("theme", () => {
  it("falls back to the system theme for unknown values", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("sepia")).toBe("system");
    expect(parseTheme(undefined)).toBe("system");
    expect(themeAttribute("system")).toBeUndefined();
  });

  it("reads the choice from the cookie string", () => {
    expect(readThemeCookie("locale=ru; theme=light; a11y=x")).toBe("light");
    expect(readThemeCookie("locale=ru")).toBe("system");
  });

  it("sets the attribute for a fixed theme and removes it for the system one", () => {
    applyTheme("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(readThemeCookie(document.cookie)).toBe("dark");

    applyTheme("system");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(readThemeCookie(document.cookie)).toBe("system");
  });
});
