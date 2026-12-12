import { z } from "zod";

export const jobStatuses = ["queued", "running", "succeeded", "failed", "cancelled"] as const;

export const jobSchema = z.object({
  id: z.string(),
  kind: z.string(),
  status: z.enum(jobStatuses),
  attempts: z.number(),
  error_code: z.string().nullable(),
  finished_at: z.string().nullable(),
});

export type Job = z.infer<typeof jobSchema>;

export function isFinished(job: Job | undefined): boolean {
  return job?.status === "succeeded" || job?.status === "failed" || job?.status === "cancelled";
}
