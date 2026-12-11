import en from "@messages/en.json";
import ky from "@messages/ky.json";
import ru from "@messages/ru.json";
import { describe, expect, it } from "vitest";

function flatten(messages: object, prefix = ""): Map<string, unknown> {
  const entries = new Map<string, unknown>();

  for (const [key, value] of Object.entries(messages as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "object" && value !== null) {
      for (const [nestedPath, nestedValue] of flatten(value, path)) {
        entries.set(nestedPath, nestedValue);
      }
    } else {
      entries.set(path, value);
    }
  }

  return entries;
}

const reference = flatten(ru);

describe.each([
  ["ky", ky],
  ["en", en],
])("%s messages", (_, messages) => {
  it("have the same keys as ru", () => {
    expect([...flatten(messages).keys()].sort()).toEqual([...reference.keys()].sort());
  });
});

describe.each([
  ["ru", ru],
  ["ky", ky],
  ["en", en],
])("%s messages", (_, messages) => {
  it("have only non-empty strings", () => {
    for (const [path, value] of flatten(messages)) {
      expect(typeof value === "string" && value.trim().length > 0, path).toBe(true);
    }
  });
});
