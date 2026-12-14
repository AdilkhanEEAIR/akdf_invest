import { describe, expect, it } from "vitest";
import {
  buildTargets,
  createRng,
  MERGE_START,
  pointInRings,
  progress,
  repelOffset,
  sampleCountry,
  sampleMark,
  SCENE_END,
} from "./shapes";
import { KYRGYZSTAN, MARK_GRID } from "./shapes-data";

describe("particle bridge shapes", () => {
  it("repeats the same points for the same seed", () => {
    const first = sampleCountry(KYRGYZSTAN, 50, createRng(1));
    const second = sampleCountry(KYRGYZSTAN, 50, createRng(1));

    expect(Array.from(first)).toEqual(Array.from(second));
  });

  it("puts the inner points of a country inside its border", () => {
    const count = 200;
    const points = sampleCountry(KYRGYZSTAN, count, createRng(2));
    const inner = Array.from({ length: count }, (_, index) => index).slice(
      Math.round(count * 0.35),
    );

    for (const index of inner) {
      expect(pointInRings(points[index * 2] ?? 0, points[index * 2 + 1] ?? 0, KYRGYZSTAN)).toBe(
        true,
      );
    }
  });

  it("takes both the gold and the dark part of the fund mark", () => {
    const { gold } = sampleMark(MARK_GRID, 600, createRng(3));
    const golden = Array.from(gold).filter((value) => value === 1).length;

    expect(golden).toBeGreaterThan(100);
    expect(golden).toBeLessThan(500);
  });

  it("pairs country and mark points from left to right so the flow goes one way", () => {
    const targets = buildTargets(400, createRng(4));
    const firstX = targets.countries[0] ?? 0;
    const lastX = targets.countries[(targets.count - 1) * 2] ?? 0;

    expect(firstX).toBeLessThan(0);
    expect(lastX).toBeGreaterThan(0);
    expect(targets.mark[0] ?? 0).toBeLessThan(targets.mark[(targets.count - 1) * 2] ?? 0);
    expect(targets.mergeDelay[0]).toBeLessThan(targets.mergeDelay[targets.count - 1] ?? 0);
  });

  it("forms the countries before merging and ends on the mark", () => {
    expect(progress(0, 0, 1.4)).toBe(0);
    expect(progress(MERGE_START - 0.1, MERGE_START, 1.8)).toBe(0);
    expect(progress(SCENE_END, MERGE_START, 1.8)).toBe(1);
  });

  it("pushes points away from the cursor only inside the radius", () => {
    expect(repelOffset(1, 0, 0, 0, 0.3)).toEqual([0, 0]);
    const [x, y] = repelOffset(0.1, 0, 0, 0, 0.3);

    expect(x).toBeGreaterThan(0);
    expect(y).toBe(0);
  });
});
