import { describe, expect, it } from "vitest";
import { activeOptions } from "./schema";

const item = (id: string, name_ru: string, is_active = true) => ({
  id,
  name_ru,
  name_ky: `${name_ru} ky`,
  name_en: `${name_ru} en`,
  is_active,
});

describe("activeOptions", () => {
  it("keeps active items sorted by the localized name", () => {
    const items = [item("3", "Чуйская область"), item("1", "Бишкек"), item("2", "Архив", false)];

    expect(activeOptions(items, "ru")).toEqual([
      { id: "1", name: "Бишкек" },
      { id: "3", name: "Чуйская область" },
    ]);
    expect(activeOptions(items, "en")[0]?.name).toBe("Бишкек en");
  });
});
