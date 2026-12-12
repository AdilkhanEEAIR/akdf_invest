import { useQuery } from "@tanstack/react-query";
import { apiRequest, isApiError } from "@/shared/api";
import {
  riskModelSchema,
  riskScoreSchema,
  scoringStartedSchema,
  type RiskModel,
  type RiskScore,
} from "../model/schema";

export const riskScoreKeys = {
  latest: (applicationId: string) => ["risk-score", applicationId] as const,
  model: ["risk-model"] as const,
};

async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (isApiError(error) && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function fetchRiskScore(applicationId: string): Promise<RiskScore | null> {
  return orNull(
    apiRequest(`/applications/${applicationId}/risk-score`, { schema: riskScoreSchema }),
  );
}

export function fetchRiskModel(): Promise<RiskModel | null> {
  return orNull(apiRequest("/risk-model", { schema: riskModelSchema }));
}

export async function recalculateRisk(applicationId: string): Promise<string> {
  return (
    await apiRequest(`/applications/${applicationId}/risk-score`, {
      method: "POST",
      schema: scoringStartedSchema,
    })
  ).job_id;
}

export function useRiskScore(applicationId: string) {
  return useQuery({
    queryKey: riskScoreKeys.latest(applicationId),
    queryFn: () => fetchRiskScore(applicationId),
  });
}

export function useRiskModel() {
  return useQuery({ queryKey: riskScoreKeys.model, queryFn: fetchRiskModel });
}
