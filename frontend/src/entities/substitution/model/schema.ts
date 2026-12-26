import { z } from "zod";

export const substitutionSchema = z.object({
  id: z.string(),
  substitute_id: z.string(),
  substitute_name: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
  state: z.enum(["planned", "active", "finished", "cancelled"]),
});

export const substitutionListSchema = z.object({
  items: z.array(substitutionSchema),
  replacing: z.array(z.object({ full_name: z.string(), ends_on: z.string() })),
  people: z.array(z.object({ id: z.string(), full_name: z.string() })),
});

export type Substitution = z.infer<typeof substitutionSchema>;
export type SubstitutionList = z.infer<typeof substitutionListSchema>;

export const LONGEST_SUBSTITUTION_DAYS = 90;
