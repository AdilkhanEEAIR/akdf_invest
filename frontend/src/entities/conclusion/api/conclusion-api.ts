import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { conclusionSchema, type Conclusion, type ConclusionPayload } from "../model/schema";

export const conclusionKeys = {
  detail: (applicationId: string) => ["conclusion", applicationId] as const,
  draft: (applicationId: string) => ["conclusion-draft", applicationId] as const,
};

export function fetchConclusion(applicationId: string): Promise<Conclusion | null> {
  return apiRequest(`/applications/${applicationId}/conclusion`, {
    schema: conclusionSchema.nullable(),
  });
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
