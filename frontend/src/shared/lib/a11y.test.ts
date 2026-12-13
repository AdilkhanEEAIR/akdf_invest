import { afterEach, describe, expect, it } from "vitest";
import { a11yAttributes, a11yDefaults, applyA11y, parseA11y, readA11yCookie } from "./a11y";

afterEach(() => {
  applyA11y(null);
});

describe("a11y settings", () => {
  it("parses a valid cookie and rejects broken or unknown values", () => {
    const raw = encodeURIComponent(JSON.stringify({ ...a11yDefaults, scheme: "blue" }));
    expect(parseA11y(raw)?.scheme).toBe("blue");
    expect(parseA11y("%7Bbroken")).toBeNull();
    expect(
      parseA11y(encodeURIComponent(JSON.stringify({ ...a11yDefaults, size: "300" }))),
    ).toBeNull();
    expect(parseA11y(undefined)).toBeNull();
  });

  it("turns settings into html attributes", () => {
    expect(a11yAttributes(null)).toEqual({});
    expect(a11yAttributes(a11yDefaults)).toEqual({
      "data-a11y-size": "150",
      "data-a11y-scheme": "bw",
      "data-a11y-spacing": "normal",
      "data-a11y-font": "sans",
      "data-a11y-images": "show",
      "data-a11y-motion": "on",
    });
  });

  it("applies and clears the attributes and the cookie", () => {
    applyA11y({ ...a11yDefaults, motion: "off" });
    expect(document.documentElement.getAttribute("data-a11y-motion")).toBe("off");
    expect(readA11yCookie(document.cookie)?.motion).toBe("off");

    applyA11y(null);
    expect(document.documentElement.hasAttribute("data-a11y-size")).toBe(false);
    expect(readA11yCookie(document.cookie)).toBeNull();
  });
});
