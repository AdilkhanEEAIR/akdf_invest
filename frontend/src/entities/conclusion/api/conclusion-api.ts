import { useQuery } from "@tanstack/react-query";
import { apiRequest, isApiError } from "@/shared/api";
import { conclusionSchema, type Conclusion, type ConclusionPayload } from "../model/schema";

export const conclusionKeys = {
  detail: (applicationId: string) => ["conclusion", applicationId] as const,
};

export async function fetchConclusion(applicationId: string): Promise<Conclusion | null> {
  try {
    return await apiRequest(`/applications/${applicationId}/conclusion`, {
      schema: conclusionSchema,
    });
  } catch (error) {
    if (isApiError(error) && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function saveConclusion(
  applicationId: string,
  payload: ConclusionPayload,
): Promise<Conclusion> {
  return apiRequest(`/applications/${applicationId}/conclusion`, {
    method: "PUT",
    body: payload,
    schema: conclusionSchema,
  });
}

export function useConclusion(applicationId: string) {
  return useQuery({
    queryKey: conclusionKeys.detail(applicationId),
    queryFn: () => fetchConclusion(applicationId),
  });
}
