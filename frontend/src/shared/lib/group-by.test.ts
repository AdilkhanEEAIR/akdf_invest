import { describe, expect, it } from "vitest";
import { groupBy } from "./group-by";

describe("groupBy", () => {
  it("keeps the order of groups and items", () => {
    expect(groupBy(["b1", "a1", "b2"], (item) => item.slice(0, 1))).toEqual([
      ["b", ["b1", "b2"]],
      ["a", ["a1"]],
    ]);
  });
});
