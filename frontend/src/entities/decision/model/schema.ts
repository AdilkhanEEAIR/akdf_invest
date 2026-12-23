import { z } from "zod";

export const decisionSchema = z.object({
  application_id: z.string(),
  decided_by_id: z.string().nullable(),
  outcome: z.enum(["approved", "rejected"]),
  rationale: z.string().nullable(),
  reasons: z.array(z.string()).default([]),
  approved_amount: z.number().nullable(),
  approved_share_percent: z.number().nullable(),
  conditions: z.string().nullable(),
  created_at: z.string(),
});

export type Decision = z.infer<typeof decisionSchema>;
export type DecisionOutcome = Decision["outcome"];

export interface DecisionPayload {
  outcome: DecisionOutcome;
  rationale: string;
  approved_amount?: number;
  approved_share_percent?: number;
  conditions?: string;
}
