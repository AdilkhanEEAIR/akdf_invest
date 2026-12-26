import { z } from "zod";

export const analystReportKinds = ["excel_export", "memorandum", "presentation"] as const;
export const reportKinds = [...analystReportKinds, "board_protocol", "dossier"] as const;
export const DOSSIER_KEPT_DAYS = 7;

export const reportSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  kind: z.enum(reportKinds),
  status: z.enum(["pending", "ready", "failed"]),
  locale: z.string(),
  filename: z.string().nullable(),
  size_bytes: z.number().nullable(),
  job_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const reportListSchema = z.object({ items: z.array(reportSchema) });
export const reportStartedSchema = z.object({ report_id: z.string(), job_id: z.string() });

export type Report = z.infer<typeof reportSchema>;
export type ReportKind = (typeof reportKinds)[number];
