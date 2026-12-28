import { describe, expect, it } from "vitest";
import { questionCodeFrom } from "./question-link";

const code = "aB3-xY_9kLmNoPqRsTuVwXyZ0123456789abcdefghi";

describe("questionCodeFrom", () => {
  it("takes the code from a whole link or from the code itself", () => {
    expect(questionCodeFrom(` https://fund.example.test/ru/questions#${code} `)).toBe(code);
    expect(questionCodeFrom(code)).toBe(code);
  });

  it("refuses a cut link and other text", () => {
    expect(questionCodeFrom("https://fund.example.test/ru/questions")).toBeNull();
    expect(questionCodeFrom("https://fund.example.test/ru/questions#")).toBeNull();
    expect(questionCodeFrom("когда ответят")).toBeNull();
  });
});
