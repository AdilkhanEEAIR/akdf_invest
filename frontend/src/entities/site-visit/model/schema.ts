import { z } from "zod";

export const siteVisitSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  visited_on: z.string(),
  participants: z.string(),
  findings: z.string(),
  created_by: z.string().nullable(),
  photos: z.array(z.object({ id: z.string(), filename: z.string() })),
});

export const siteVisitListSchema = z.object({ items: z.array(siteVisitSchema) });

export type SiteVisit = z.infer<typeof siteVisitSchema>;
