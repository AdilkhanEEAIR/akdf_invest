import { z } from "zod";
import { recommendations, type ConclusionPayload } from "@/entities/conclusion";

export type ConclusionMessage =
  | "recommendationRequired"
  | "summaryLength"
  | "conditionsRequired"
  | "amountRange"
  | "shareLimit"
  | "rationaleLength";

export interface ProposalLimits {
  enabled: boolean;
  total: number | null;
  maxShare: number | null;
}

export const NO_PROPOSAL: ProposalLimits = { enabled: false, total: null, maxShare: null };

export function proposedShare(amount: number, total: number | null): number | null {
  if (!total || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  return Math.round((amount / total) * 10_000) / 100;
}

export function createConclusionSchema(
  message: (key: ConclusionMessage) => string,
  limits: ProposalLimits = NO_PROPOSAL,
) {
  return z
    .object({
      recommendation: z
        .enum(["", ...recommendations])
        .refine((value) => value !== "", message("recommendationRequired")),
      summary: z.string().trim().min(50, message("summaryLength")).max(5000),
      strengths: z.string().trim().max(5000),
      risks: z.string().trim().max(5000),
      conditions: z.string().trim().max(5000),
      proposed_amount: z.union([z.number(), z.nan()]),
      proposed_rationale: z.string().trim().max(5000),
    })
    .refine(
      (values) => values.recommendation !== "approve_with_conditions" || values.conditions !== "",
      { path: ["conditions"], error: message("conditionsRequired") },
    )
    .refine(
      ({ proposed_amount: amount }) =>
        !limits.enabled ||
        (Number.isInteger(amount) &&
          amount > 0 &&
          (limits.total === null || amount <= limits.total)),
      { path: ["proposed_amount"], error: message("amountRange") },
    )
    .refine(
      (values) => {
        const share = proposedShare(values.proposed_amount, limits.total);
        return (
          !limits.enabled || limits.maxShare === null || share === null || share <= limits.maxShare
        );
      },
      { path: ["proposed_amount"], error: message("shareLimit") },
    )
    .refine((values) => !limits.enabled || values.proposed_rationale.length >= 20, {
      path: ["proposed_rationale"],
      error: message("rationaleLength"),
    });
}

type ConclusionSchema = ReturnType<typeof createConclusionSchema>;
export type ConclusionValues = z.input<ConclusionSchema>;
export type ReadyConclusion = z.output<ConclusionSchema>;

export function toConclusionPayload(
  values: ReadyConclusion,
  limits: ProposalLimits = NO_PROPOSAL,
): ConclusionPayload {
  const base = {
    recommendation: values.recommendation,
    summary: values.summary,
    strengths: values.strengths || null,
    risks: values.risks || null,
    conditions: values.conditions || null,
  };
  const share = proposedShare(values.proposed_amount, limits.total);
  if (!limits.enabled || share === null) {
    return base;
  }
  return {
    ...base,
    proposed_amount: values.proposed_amount,
    proposed_share_percent: share,
    proposed_rationale: values.proposed_rationale,
  };
}
