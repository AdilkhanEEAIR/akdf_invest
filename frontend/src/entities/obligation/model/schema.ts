import { z } from "zod";

export const obligationKinds = ["before_funding", "one_time", "recurring"] as const;
export const obligationPeriods = ["quarter", "year"] as const;

export const projectFileSchema = z.object({
  id: z.string(),
  filename: z.string(),
  mime_type: z.string(),
  size_bytes: z.number(),
});

export const obligationSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  title: z.string(),
  kind: z.enum(obligationKinds),
  period: z.enum(obligationPeriods).nullable(),
  due_on: z.string().nullable(),
  status: z.enum(["open", "submitted", "fulfilled", "breached", "waived"]),
  overdue: z.boolean(),
  comment: z.string().nullable(),
  note: z.string().nullable(),
  file: projectFileSchema.nullable(),
  submitted_on: z.string().nullable(),
  closed_on: z.string().nullable(),
  checked_by: z.string().nullable(),
});

export const obligationListSchema = z.object({ items: z.array(obligationSchema) });

export type Obligation = z.infer<typeof obligationSchema>;
export type ObligationKind = Obligation["kind"];
export type ObligationPeriod = (typeof obligationPeriods)[number];
export type ObligationStatus = Obligation["status"];
export type ProjectFile = z.infer<typeof projectFileSchema>;
