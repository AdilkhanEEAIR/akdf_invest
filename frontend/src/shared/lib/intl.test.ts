import { describe, expect, it } from "vitest";
import { dateTimeFormat, numberFormat } from "./intl";

const dateOptions: Intl.DateTimeFormatOptions[] = [
  { dateStyle: "full" },
  { dateStyle: "long" },
  { dateStyle: "medium" },
  { dateStyle: "short" },
  { dateStyle: "long", timeZone: "UTC" },
  { dateStyle: "medium", timeStyle: "short" },
  { dateStyle: "short", timeStyle: "medium" },
  { dateStyle: "short", timeStyle: "short" },
  { weekday: "narrow" },
  { weekday: "long" },
  { month: "long" },
  { day: "numeric", month: "long" },
  { day: "numeric", month: "long", year: "numeric" },
  { hour: "2-digit", minute: "2-digit" },
];

const dates = Array.from({ length: 12 }, (_, month) =>
  [1, 9, 28].map((day) => new Date(2026, month, day, (month * 5 + day) % 24, day + month, month)),
).flat();

const numberCases: [Intl.NumberFormatOptions, number[]][] = [
  [{}, [0, 7, 1234, 1234567.891, -1234.5]],
  [{ maximumFractionDigits: 1 }, [0.45, 1536.25, 99.99]],
  [{ maximumFractionDigits: 2 }, [1234.5678, 0.005, 38.888]],
  [{ minimumFractionDigits: 2, maximumFractionDigits: 2 }, [38.888, 49, 0]],
  [{ style: "currency", currency: "USD", maximumFractionDigits: 0 }, [0, 450, 400000, 1200000]],
  [
    { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 },
    [950, 100000, 1200000, 25000000, 5000000000],
  ],
  [{ style: "percent" }, [0.25, 0.4999]],
];

describe("dateTimeFormat", () => {
  it.each(dateOptions)("formats Kyrgyz dates like the CLDR data in Node: %o", (options) => {
    const ours = dateTimeFormat("ky", options);
    const reference = new Intl.DateTimeFormat("ky", options);
    for (const date of dates) {
      expect(ours.format(date)).toBe(reference.format(date));
    }
  });

  it("uses Intl directly for Russian and English", () => {
    const date = new Date(2026, 11, 16, 13, 5);
    for (const locale of ["ru", "en"]) {
      expect(dateTimeFormat(locale, { dateStyle: "long" }).format(date)).toBe(
        new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(date),
      );
    }
  });
});

describe("numberFormat", () => {
  it.each(numberCases)(
    "formats Kyrgyz numbers like the CLDR data in Node: %o",
    (options, values) => {
      const ours = numberFormat("ky", options);
      const reference = new Intl.NumberFormat("ky", options);
      for (const value of values) {
        expect(ours.format(value)).toBe(reference.format(value));
      }
    },
  );

  it("uses Intl directly for Russian and English", () => {
    for (const locale of ["ru", "en"]) {
      expect(numberFormat(locale, { maximumFractionDigits: 1 }).format(1234.56)).toBe(
        new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(1234.56),
      );
    }
  });
});
