import { describe, expect, it } from "vitest";
import { activeSteps, nextStep, previousStep, stepIndex } from "./steps";

describe("wizard steps", () => {
  it("goes through the documents step before the review", () => {
    expect(activeSteps).toEqual(["company", "project", "finance", "documents", "review"]);
    expect(nextStep("finance")).toBe("documents");
    expect(nextStep("documents")).toBe("review");
  });

  it("knows the neighbours of every step", () => {
    expect(stepIndex("company")).toBe(0);
    expect(previousStep("company")).toBeNull();
    expect(previousStep("review")).toBe("documents");
    expect(nextStep("review")).toBeNull();
  });
});
