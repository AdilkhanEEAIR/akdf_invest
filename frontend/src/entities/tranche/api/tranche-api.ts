import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import { trancheListSchema, trancheSchema, type Tranche } from "../model/schema";

export interface TrancheInput {
  amount: number;
  purpose: string;
  planned_on: string;
  obligation_ids: string[];
}

export function useTranches(projectId: string) {
  return useQuery({
    queryKey: ["portfolio", "project", projectId, "tranches"] as const,
    queryFn: () =>
      apiRequest(`/portfolio/projects/${projectId}/tranches`, { schema: trancheListSchema }),
  });
}

export function createTranche(projectId: string, body: TrancheInput): Promise<Tranche> {
  return apiRequest(`/portfolio/projects/${projectId}/tranches`, {
    method: "POST",
    body,
    schema: trancheSchema,
  });
}

export function updateTranche(id: string, body: TrancheInput): Promise<Tranche> {
  return apiRequest(`/portfolio/tranches/${id}`, { method: "PATCH", body, schema: trancheSchema });
}

export async function deleteTranche(id: string): Promise<void> {
  await apiRequest(`/portfolio/tranches/${id}`, { method: "DELETE", schema: z.undefined() });
}

export function requestTranche(id: string): Promise<Tranche> {
  return apiRequest(`/portfolio/tranches/${id}/request`, { method: "POST", schema: trancheSchema });
}

export function decideTranche(
  id: string,
  body: { approve: boolean; note: string | null },
): Promise<Tranche> {
  return apiRequest(`/portfolio/tranches/${id}/decide`, {
    method: "POST",
    body,
    schema: trancheSchema,
  });
}

export function payTranche(id: string, paidOn: string): Promise<Tranche> {
  return apiRequest(`/portfolio/tranches/${id}/pay`, {
    method: "POST",
    body: { paid_on: paidOn },
    schema: trancheSchema,
  });
}
