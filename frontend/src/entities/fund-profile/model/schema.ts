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
