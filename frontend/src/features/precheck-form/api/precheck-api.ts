import { evaluationResultSchema, type EvaluationResult } from "@/entities/rule-evaluation";
import { apiRequest } from "@/shared/api";
import type { PrecheckValues } from "../model/precheck-schema";

export function precheckRequest(values: PrecheckValues, locale: string): Promise<EvaluationResult> {
  return apiRequest("/precheck", {
    method: "POST",
    body: values,
    schema: evaluationResultSchema,
    locale,
  });
}
