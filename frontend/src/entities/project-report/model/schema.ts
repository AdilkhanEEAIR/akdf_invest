import { z } from "zod";

export const projectReportSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  period: z.string(),
  due_on: z.string(),
  status: z.enum(["due", "submitted", "accepted", "returned"]),
  overdue: z.boolean(),
  revenue: z.number().nullable(),
  net_profit: z.number().nullable(),
  jobs: z.number().nullable(),
  comment: z.string().nullable(),
  note: z.string().nullable(),
  file: z.object({ id: z.string(), filename: z.string() }).nullable(),
  submitted_on: z.string().nullable(),
  checked_on: z.string().nullable(),
  checked_by: z.string().nullable(),
});

export const projectReportListSchema = z.object({ items: z.array(projectReportSchema) });

export type ProjectReport = z.infer<typeof projectReportSchema>;
export type ProjectReportStatus = ProjectReport["status"];
