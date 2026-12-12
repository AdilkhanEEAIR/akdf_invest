import { useQuery } from "@tanstack/react-query";
import { apiRequest, isApiError } from "@/shared/api";
import { decisionSchema, type Decision, type DecisionPayload } from "../model/schema";

export const decisionKeys = {
  detail: (applicationId: string) => ["decision", applicationId] as const,
};

export async function fetchDecision(applicationId: string): Promise<Decision | null> {
  try {
    return await apiRequest(`/applications/${applicationId}/decision`, { schema: decisionSchema });
  } catch (error) {
    if (isApiError(error) && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function makeDecision(applicationId: string, payload: DecisionPayload): Promise<Decision> {
  return apiRequest(`/applications/${applicationId}/decision`, {
    method: "POST",
    body: payload,
    schema: decisionSchema,
  });
}

export function useDecision(applicationId: string, enabled = true) {
  return useQuery({
    queryKey: decisionKeys.detail(applicationId),
    queryFn: () => fetchDecision(applicationId),
    enabled,
  });
}
