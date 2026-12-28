import { describe, expect, it } from "vitest";
import { termShare } from "./term";

const start = "2026-12-01T00:00:00Z";
const due = "2026-12-11T00:00:00Z";

describe("termShare", () => {
  it("shows how much of the term has passed", () => {
    expect(termShare(start, due, new Date("2026-12-06T00:00:00Z"))).toBe(0.5);
  });

  it("stays visible at the start and full after the end", () => {
    expect(termShare(start, due, new Date(start))).toBe(0.04);
    expect(termShare(start, due, new Date("2027-01-01T00:00:00Z"))).toBe(1);
    expect(termShare(due, start, new Date(start))).toBe(1);
  });
});
