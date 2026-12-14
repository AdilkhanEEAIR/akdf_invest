import { afterEach, describe, expect, it } from "vitest";
import {
  a11yAttributes,
  a11yDefaults,
  applyA11y,
  isA11yActive,
  parseA11y,
  readA11yCookie,
} from "./a11y";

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

  it("puts on html only the settings that differ from the normal site", () => {
    expect(a11yAttributes(null)).toEqual({});
    expect(a11yAttributes(a11yDefaults)).toEqual({});
    expect(a11yAttributes({ ...a11yDefaults, size: "150", motion: "off" })).toEqual({
      "data-a11y-size": "150",
      "data-a11y-motion": "off",
    });
    expect(isA11yActive(a11yDefaults)).toBe(false);
    expect(isA11yActive({ ...a11yDefaults, scheme: "wb" })).toBe(true);
  });

  it("applies the changed settings and drops the cookie when everything is normal again", () => {
    applyA11y({ ...a11yDefaults, motion: "off" });
    expect(document.documentElement.getAttribute("data-a11y-motion")).toBe("off");
    expect(document.documentElement.hasAttribute("data-a11y-size")).toBe(false);
    expect(readA11yCookie(document.cookie)?.motion).toBe("off");

    applyA11y(a11yDefaults);
    expect(document.documentElement.hasAttribute("data-a11y-motion")).toBe(false);
    expect(readA11yCookie(document.cookie)).toBeNull();
  });
});
