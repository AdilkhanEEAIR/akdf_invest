import { describe, expect, it } from "vitest";
import { digitsInput, phoneInput } from "./input-filters";

describe("phoneInput", () => {
  it("keeps the +996 prefix and nine digits", () => {
    expect(phoneInput("+996тпаа555abc12345678")).toBe("+996555123456");
    expect(phoneInput("")).toBe("+996");
    expect(phoneInput("0555 123 456")).toBe("+996555123456");
    expect(phoneInput("+996 (555) 12-34-56")).toBe("+996555123456");
  });
});

describe("digitsInput", () => {
  it("drops everything but digits and cuts to the length", () => {
    expect(digitsInput("21312324567890876543", 14)).toBe("21312324567890");
    expect(digitsInput("12a-3", 14)).toBe("123");
  });
});
