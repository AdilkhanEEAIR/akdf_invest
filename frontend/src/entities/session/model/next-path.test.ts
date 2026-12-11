import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it.each([
    ["/applicant", "/applicant"],
    ["/analyst/pipeline?tab=1", "/analyst/pipeline?tab=1"],
    [null, null],
    ["", null],
    ["https://evil.example", null],
    ["//evil.example", null],
    ["/\\evil.example", null],
  ])("turns %s into %s", (value, expected) => {
    expect(safeNextPath(value)).toBe(expected);
  });
});
