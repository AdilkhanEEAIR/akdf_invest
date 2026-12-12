import { z } from "zod";

export const ruleStatuses = ["pass", "fail", "not_applicable"] as const;
export const overallResults = ["eligible", "eligible_with_warnings", "not_eligible"] as const;

export const ruleResultSchema = z.object({
  code: z.string(),
  status: z.enum(ruleStatuses),
  severity: z.enum(["blocking", "warning"]),
  actual: z.union([z.number(), z.string(), z.array(z.string()), z.null()]),
  threshold: z.union([z.number(), z.array(z.string())]),
  unit: z.enum(["code", "percent", "number", "flags"]),
  explanation: z.string(),
});

export const evaluationResultSchema = z.object({
  overall: z.enum(overallResults),
  results: z.array(ruleResultSchema),
});

export const storedEvaluationSchema = evaluationResultSchema.extend({
  fund_profile_version: z.number(),
  created_at: z.string(),
});

export type RuleResult = z.infer<typeof ruleResultSchema>;
export type StoredEvaluation = z.infer<typeof storedEvaluationSchema>;
export type RuleValue = RuleResult["actual"] | RuleResult["threshold"];
export type EvaluationResult = z.infer<typeof evaluationResultSchema>;
export type OverallResult = EvaluationResult["overall"];
