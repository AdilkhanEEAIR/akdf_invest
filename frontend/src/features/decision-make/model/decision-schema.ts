import { z } from "zod";
import type { DecisionPayload } from "@/entities/decision";

export type DecisionMessage = "rationaleLength" | "amountRange" | "shareLimit";

export function sharePercent(amount: number, total: number | null): number | null {
  if (!total || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  return Math.round((amount / total) * 10_000) / 100;
}

export function createDecisionSchema(
  message: (key: DecisionMessage) => string,
  limits: { total: number | null; maxShare: number | null },
) {
  return z
    .object({
      outcome: z.enum(["approved", "rejected"]),
      rationale: z.string().trim().min(20, message("rationaleLength")).max(5000),
      approved_amount: z.union([z.number(), z.nan()]),
      conditions: z.string().trim().max(5000),
    })
    .refine(
      (values) =>
        values.outcome === "rejected" ||
        (Number.isInteger(values.approved_amount) &&
          values.approved_amount > 0 &&
          (limits.total === null || values.approved_amount <= limits.total)),
      { path: ["approved_amount"], error: message("amountRange") },
    )
    .refine(
      (values) => {
        const share = sharePercent(values.approved_amount, limits.total);
        return (
          values.outcome === "rejected" ||
          limits.maxShare === null ||
          share === null ||
          share <= limits.maxShare
        );
      },
      { path: ["approved_amount"], error: message("shareLimit") },
    );
}

export type DecisionValues = z.infer<ReturnType<typeof createDecisionSchema>>;

export function toDecisionPayload(values: DecisionValues, total: number | null): DecisionPayload {
  const base = {
    outcome: values.outcome,
    rationale: values.rationale,
    ...(values.conditions ? { conditions: values.conditions } : {}),
  };
  const share = sharePercent(values.approved_amount, total);
  if (values.outcome === "rejected" || share === null) {
    return base;
  }
  return { ...base, approved_amount: values.approved_amount, approved_share_percent: share };
}
