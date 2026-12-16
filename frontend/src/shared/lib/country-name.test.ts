import { describe, expect, it } from "vitest";
import { countryName, isCountryCode } from "./country-name";

describe("countryName", () => {
  it("uses the local name of Kyrgyzstan", () => {
    expect(countryName("KG", "ru")).toBe("Кыргызстан");
    expect(countryName("KG", "en")).toBe("Kyrgyzstan");
  });

  it("names other countries in the interface language", () => {
    expect(countryName("KZ", "ru")).toBe("Казахстан");
    expect(countryName("KZ", "en")).toBe("Kazakhstan");
  });

  it("names countries in Kyrgyz without the browser's Kyrgyz data", () => {
    const reference = new Intl.DisplayNames(["ky"], { type: "region" });
    for (const code of ["KG", "AZ", "KZ", "UZ", "TJ", "RU", "TR", "CN"]) {
      expect(countryName(code, "ky")).toBe(reference.of(code));
    }
  });

  it("recognises two-letter country codes only", () => {
    expect(isCountryCode("KG")).toBe(true);
    expect(isCountryCode("equity")).toBe(false);
  });
});
