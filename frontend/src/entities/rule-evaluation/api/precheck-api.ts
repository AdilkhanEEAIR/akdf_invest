import { apiRequest } from "@/shared/api";
import { evaluationResultSchema, type EvaluationResult } from "../model/schema";

export interface PrecheckPayload {
  country_code: string;
  sector_id: string;
  financing_type: string;
  total_project_cost: number;
  own_contribution: number;
  requested_amount: number;
  investment_term_months: number;
  has_prohibited_activity: boolean;
}

export function precheckRequest(
  payload: PrecheckPayload,
  locale: string,
): Promise<EvaluationResult> {
  return apiRequest("/precheck", {
    method: "POST",
    body: payload,
    schema: evaluationResultSchema,
    locale,
  });
}
