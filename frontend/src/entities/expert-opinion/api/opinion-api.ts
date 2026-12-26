import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  applicationOpinionsSchema,
  expertListSchema,
  opinionListSchema,
  opinionSchema,
  type ExpertOpinion,
  type OpinionRequest,
  type OpinionVerdict,
} from "../model/schema";

export const opinionKeys = {
  all: ["expert-opinions"] as const,
  own: ["expert-opinions", "own"] as const,
  application: (id: string) => ["expert-opinions", "application", id] as const,
  experts: ["expert-opinions", "experts"] as const,
};

export function useOwnOpinions(enabled = true) {
  return useQuery({
    queryKey: opinionKeys.own,
    queryFn: () => apiRequest("/expert-opinions", { schema: opinionListSchema }),
    enabled,
  });
}

export function useApplicationOpinions(applicationId: string) {
  return useQuery({
    queryKey: opinionKeys.application(applicationId),
    queryFn: () =>
      apiRequest(`/applications/${applicationId}/expert-opinions`, {
        schema: applicationOpinionsSchema,
      }),
  });
}

export function useExperts(enabled: boolean) {
  return useQuery({
    queryKey: opinionKeys.experts,
    queryFn: () => apiRequest("/experts", { schema: expertListSchema }),
    enabled,
  });
}

export function requestOpinion(
  applicationId: string,
  body: OpinionRequest,
): Promise<ExpertOpinion> {
  return apiRequest(`/applications/${applicationId}/expert-opinions`, {
    method: "POST",
    body,
    schema: opinionSchema,
  });
}

export function submitOpinion(
  id: string,
  body: { verdict: OpinionVerdict; body: string },
): Promise<ExpertOpinion> {
  return apiRequest(`/expert-opinions/${id}/submit`, {
    method: "POST",
    body,
    schema: opinionSchema,
  });
}

export function cancelOpinion(id: string): Promise<undefined> {
  return apiRequest(`/expert-opinions/${id}`, { method: "DELETE", schema: z.undefined() });
}
