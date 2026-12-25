import { z } from "zod";

export const draftFields = ["summary", "strengths", "risks", "conditions"] as const;
export const draftParts = ["comparison", "risk", "financial_model", "completeness"] as const;

const draftContentSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  risks: z.array(z.string()),
  conditions: z.array(z.string()),
  unverified: z.array(z.object({ field: z.enum(draftFields), text: z.string() })),
  missing: z.array(z.enum(draftParts)),
});

export const conclusionDraftSchema = z.object({
  available: z.boolean(),
  draft: z
    .object({
      status: z.enum(["pending", "running", "succeeded", "failed"]),
      content: draftContentSchema.nullable(),
      is_stale: z.boolean(),
      provider: z.string().nullable(),
      model: z.string().nullable(),
      error_code: z.string().nullable(),
      updated_at: z.string(),
    })
    .nullable(),
});

export const draftStartedSchema = z.object({ job_id: z.string() });

export type DraftField = (typeof draftFields)[number];
export type DraftContent = z.infer<typeof draftContentSchema>;
export type ConclusionDraftView = z.infer<typeof conclusionDraftSchema>;

export function isDraftBusy(view: ConclusionDraftView | undefined): boolean {
  return view?.draft?.status === "pending" || view?.draft?.status === "running";
}
