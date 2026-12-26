import { z } from "zod";

export const managementReportsSchema = z.object({
  date_from: z.string(),
  date_to: z.string(),
  regions: z.array(
    z.object({
      id: z.string().nullable(),
      title: z.string().nullable(),
      submitted: z.number(),
      requested_amount: z.number(),
      approved: z.number(),
      approved_amount: z.number(),
      jobs: z.number(),
    }),
  ),
  stages: z.array(
    z.object({ code: z.string(), title: z.string(), finished: z.number(), on_time: z.number() }),
  ),
  analysts: z.array(
    z.object({
      analyst_id: z.string().nullable(),
      name: z.string().nullable(),
      applications: z.number(),
      finished: z.number(),
      on_time: z.number(),
    }),
  ),
  pauses: z.array(
    z.object({
      application_id: z.string(),
      number: z.string().nullable(),
      title: z.string().nullable(),
      days: z.number(),
    }),
  ),
});

const packSchema = z.object({
  id: z.string(),
  month: z.string(),
  locale: z.enum(["ru", "ky", "en"]),
  created_at: z.string(),
});

export const packListSchema = z.object({ items: z.array(packSchema), latest_month: z.string() });
export { packSchema };

export type ManagementReports = z.infer<typeof managementReportsSchema>;
export type ManagementPack = z.infer<typeof packSchema>;
export type PackList = z.infer<typeof packListSchema>;
