import { z } from "zod";
import { recommendations, type ConclusionPayload } from "@/entities/conclusion";

export type ConclusionMessage = "summaryLength" | "conditionsRequired";

export function createConclusionSchema(message: (key: ConclusionMessage) => string) {
  return z
    .object({
      recommendation: z.enum(recommendations),
      summary: z.string().trim().min(50, message("summaryLength")).max(5000),
      strengths: z.string().trim().max(5000),
      risks: z.string().trim().max(5000),
      conditions: z.string().trim().max(5000),
    })
    .refine(
      (values) => values.recommendation !== "approve_with_conditions" || values.conditions !== "",
      { path: ["conditions"], error: message("conditionsRequired") },
    );
}

export type ConclusionValues = z.infer<ReturnType<typeof createConclusionSchema>>;

export function toConclusionPayload(values: ConclusionValues): ConclusionPayload {
  return {
    recommendation: values.recommendation,
    summary: values.summary,
    strengths: values.strengths || null,
    risks: values.risks || null,
    conditions: values.conditions || null,
  };
}
