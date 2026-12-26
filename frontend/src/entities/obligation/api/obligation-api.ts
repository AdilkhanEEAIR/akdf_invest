import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest, apiUpload } from "@/shared/api";
import {
  obligationListSchema,
  obligationSchema,
  type Obligation,
  type ObligationKind,
  type ObligationPeriod,
} from "../model/schema";

export interface ObligationInput {
  title: string;
  kind: ObligationKind;
  period: ObligationPeriod | null;
  due_on: string | null;
}

export const obligationKeys = {
  list: (projectId: string) => ["portfolio", "project", projectId, "obligations"] as const,
};

export function useObligations(projectId: string) {
  return useQuery({
    queryKey: obligationKeys.list(projectId),
    queryFn: () =>
      apiRequest(`/portfolio/projects/${projectId}/obligations`, { schema: obligationListSchema }),
  });
}

export function createObligation(projectId: string, body: ObligationInput): Promise<Obligation> {
  return apiRequest(`/portfolio/projects/${projectId}/obligations`, {
    method: "POST",
    body,
    schema: obligationSchema,
  });
}

export function updateObligation(id: string, body: ObligationInput): Promise<Obligation> {
  return apiRequest(`/portfolio/obligations/${id}`, {
    method: "PATCH",
    body,
    schema: obligationSchema,
  });
}

export function reviewObligation(
  id: string,
  body: { action: "accept" | "return" | "breach" | "waive"; note: string | null },
): Promise<Obligation> {
  return apiRequest(`/portfolio/obligations/${id}/review`, {
    method: "POST",
    body,
    schema: obligationSchema,
  });
}

export function submitObligation(id: string, file: File, comment: string): Promise<Obligation> {
  const form = new FormData();
  form.set("file", file);
  form.set("comment", comment);
  return apiUpload(`/portfolio/obligations/${id}/submit`, { form, schema: obligationSchema });
}

export function projectFileUrl(id: string): string {
  return `${API_PREFIX}/portfolio/files/${id}`;
}
