import { describe, expect, it } from "vitest";
import { activeSteps, nextStep, previousStep, stepIndex, toActiveStep } from "./steps";

describe("wizard steps", () => {
  it("skips the documents step until uploads exist", () => {
    expect(activeSteps).toEqual(["company", "project", "finance", "review"]);
    expect(toActiveStep("documents")).toBe("review");
    expect(nextStep("finance")).toBe("review");
  });

  it("knows the neighbours of every step", () => {
    expect(stepIndex("company")).toBe(0);
    expect(previousStep("company")).toBeNull();
    expect(previousStep("review")).toBe("finance");
    expect(nextStep("review")).toBeNull();
  });
});
