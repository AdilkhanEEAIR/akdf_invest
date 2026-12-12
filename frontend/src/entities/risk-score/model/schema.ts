import { z } from "zod";

export const riskBands = ["low", "medium", "high"] as const;

export const contributionSchema = z.object({
  feature: z.string(),
  value: z.union([z.number(), z.string()]),
  contribution: z.number(),
});

export const riskScoreSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  score: z.number(),
  band: z.enum(riskBands),
  base_value: z.number(),
  contributions: z.array(contributionSchema),
  features: z.record(z.string(), z.union([z.number(), z.string()])),
  model_version: z.string(),
  created_at: z.string(),
});

export const riskModelSchema = z.object({
  version: z.string(),
  algorithm: z.string(),
  metrics: z.record(z.string(), z.unknown()),
  feature_names: z.array(z.string()),
  dataset_meta: z.record(z.string(), z.unknown()),
  limitations: z.array(z.string()),
  created_at: z.string(),
});

export const scoringStartedSchema = z.object({ job_id: z.string() });

export type RiskBand = (typeof riskBands)[number];
export type Contribution = z.infer<typeof contributionSchema>;
export type RiskScore = z.infer<typeof riskScoreSchema>;
export type RiskModel = z.infer<typeof riskModelSchema>;

export function rocAuc(model: RiskModel): number | null {
  const value = model.metrics.roc_auc;
  return typeof value === "number" ? value : null;
}
