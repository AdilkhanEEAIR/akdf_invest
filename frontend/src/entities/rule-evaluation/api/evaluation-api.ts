import { useQuery } from "@tanstack/react-query";
import { apiRequest, isApiError } from "@/shared/api";
import { storedEvaluationSchema, type StoredEvaluation } from "../model/schema";

export const ruleEvaluationKeys = {
  latest: (applicationId: string, locale: string) =>
    ["rule-evaluation", applicationId, locale] as const,
};

export async function fetchLatestEvaluation(
  applicationId: string,
  locale: string,
): Promise<StoredEvaluation | null> {
  try {
    return await apiRequest(`/applications/${applicationId}/rule-evaluation`, {
      schema: storedEvaluationSchema,
      locale,
    });
  } catch (error) {
    if (isApiError(error) && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function useLatestEvaluation(applicationId: string, locale: string) {
  return useQuery({
    queryKey: ruleEvaluationKeys.latest(applicationId, locale),
    queryFn: () => fetchLatestEvaluation(applicationId, locale),
  });
}

export function rerunEvaluation(applicationId: string, locale: string): Promise<StoredEvaluation> {
  return apiRequest(`/applications/${applicationId}/rule-evaluation`, {
    method: "POST",
    schema: storedEvaluationSchema,
    locale,
  });
}
