import { describe, expect, it } from "vitest";
import { nextLevel } from "./home-steps";

describe("how it works stepper", () => {
  it("lights the steps one by one, holds, then turns them off in reverse", () => {
    const levels: number[] = [];
    let state = { level: 0, rising: true };
    for (let i = 0; i < 9; i += 1) {
      const next = nextLevel(state.level, state.rising);
      levels.push(next.level);
      state = next;
    }

    expect(levels).toEqual([1, 2, 3, 4, 3, 2, 1, 0, 1]);
  });

  it("holds longer on the full set than between steps", () => {
    expect(nextLevel(3, true).delay).toBeGreaterThan(nextLevel(1, true).delay);
    expect(nextLevel(3, false).delay).toBeLessThan(nextLevel(1, true).delay);
  });
});
