import { describe, expect, it } from "vitest";
import { parseNavMode, saveNavMode } from "./nav-mode";

describe("nav mode", () => {
  it("falls back to the width of the window for unknown values", () => {
    expect(parseNavMode(undefined)).toBe("auto");
    expect(parseNavMode("huge")).toBe("auto");
    expect(parseNavMode("wide")).toBe("wide");
    expect(parseNavMode("narrow")).toBe("narrow");
  });

  it("keeps the choice in a cookie", () => {
    saveNavMode("narrow");

    expect(document.cookie).toContain("cabinet-nav=narrow");
  });
});
