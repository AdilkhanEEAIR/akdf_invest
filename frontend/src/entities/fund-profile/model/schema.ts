import { z } from "zod";

export const fundConditionSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
});

export const fundConditionsSchema = z.object({
  name: z.string(),
  currency: z.string(),
  decision_deadline_months: z.number(),
  parameters: z.record(z.string(), z.union([z.array(z.string()), z.number()])),
  required_document_kinds: z.array(z.string()).default([]),
  conditions: z.array(fundConditionSchema),
});

export type FundCondition = z.infer<typeof fundConditionSchema>;
export type FundConditions = z.infer<typeof fundConditionsSchema>;

export function numberParameter(
  parameters: FundConditions["parameters"] | undefined,
  name: string,
): number | null {
  const value = parameters?.[name];
  return typeof value === "number" ? value : null;
}

const textItemSchema = z.object({ id: z.string(), title: z.string(), body: z.string() });

export const ruleDefinitionSchema = z.object({
  code: z.string(),
  kind: z.string(),
  severity: z.enum(["blocking", "warning"]),
  inputs: z.array(z.string()),
  parameter: z.string(),
  enabled: z.boolean(),
});

export const reviewStageSchema = z.object({
  code: z.string(),
  names: z.object({ ru: z.string(), ky: z.string(), en: z.string() }),
  status: z.enum(["in_review", "committee"]),
  working_days: z.number(),
});

export const profileConfigSchema = z.object({
  currency: z.string(),
  decision_deadline_months: z.number(),
  deadline_warning_days: z.number(),
  required_document_kinds: z.array(z.string()),
  comparison_tolerance_percent: z.number(),
  portfolio_signal_threshold_percent: z.number(),
  parameters: z.record(z.string(), z.union([z.array(z.string()), z.number()])),
  rules: z.array(ruleDefinitionSchema),
  review_route: z.array(reviewStageSchema).optional(),
  holidays: z.array(z.string()).optional(),
  utc_offset_hours: z.number().optional(),
  required_expertise: z.array(z.string()).optional(),
  second_step_roles: z.array(z.string()).optional(),
  voting: z.object({ quorum: z.number() }).nullable().optional(),
});

export const rulesTextSchema = z.object({
  ru: z.array(textItemSchema),
  ky: z.array(textItemSchema),
  en: z.array(textItemSchema),
});

export const adminProfileSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  version: z.number(),
  config: profileConfigSchema,
  rules_text: rulesTextSchema,
  updated_at: z.string(),
});

export type ProfileConfig = z.infer<typeof profileConfigSchema>;
export type ReviewStage = z.infer<typeof reviewStageSchema>;
export type RulesText = z.infer<typeof rulesTextSchema>;
export type AdminProfile = z.infer<typeof adminProfileSchema>;
export type TextLanguage = keyof RulesText;
