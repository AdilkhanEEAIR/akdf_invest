import { z } from "zod";

export const recommendations = ["approve", "approve_with_conditions", "reject"] as const;

export const conclusionSchema = z.object({
  application_id: z.string(),
  author_id: z.string(),
  recommendation: z.enum(recommendations),
  summary: z.string(),
  strengths: z.string().nullable(),
  risks: z.string().nullable(),
  conditions: z.string().nullable(),
  updated_at: z.string(),
});

export type Conclusion = z.infer<typeof conclusionSchema>;
export type Recommendation = (typeof recommendations)[number];

export interface ConclusionPayload {
  recommendation: Recommendation;
  summary: string;
  strengths: string | null;
  risks: string | null;
  conditions: string | null;
}
