import { z } from "zod";

const localizedNames = {
  name_ru: z.string(),
  name_ky: z.string(),
  name_en: z.string(),
};

export const sectorSchema = z.object({
  id: z.string(),
  code: z.string(),
  ...localizedNames,
  is_active: z.boolean(),
  is_priority: z.boolean(),
});

export const regionSchema = z.object({
  id: z.string(),
  code: z.string(),
  ...localizedNames,
  latitude: z.number(),
  longitude: z.number(),
  is_active: z.boolean(),
});

export const sectorListSchema = z.object({ items: z.array(sectorSchema) });
export const regionListSchema = z.object({ items: z.array(regionSchema) });

export type Sector = z.infer<typeof sectorSchema>;
export type Region = z.infer<typeof regionSchema>;

export interface LocalizedNames {
  name_ru: string;
  name_ky: string;
  name_en: string;
}

export function localizedName(item: LocalizedNames, locale: string): string {
  if (locale === "ky") {
    return item.name_ky;
  }
  return locale === "en" ? item.name_en : item.name_ru;
}
