import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  portfolioReturnsSchema,
  returnsSchema,
  type CashflowKind,
  type ExitPlan,
  type ProjectReturns,
} from "../model/schema";

export interface CashflowInput {
  paid_on: string;
  amount: number;
  kind: CashflowKind;
  note: string | null;
}

export function useProjectReturns(projectId: string) {
  return useQuery({
    queryKey: ["portfolio", "project", projectId, "returns"] as const,
    queryFn: () =>
      apiRequest(`/portfolio/projects/${projectId}/returns`, { schema: returnsSchema }),
  });
}

export function usePortfolioReturns() {
  return useQuery({
    queryKey: ["portfolio", "returns"] as const,
    queryFn: () => apiRequest("/portfolio/returns", { schema: portfolioReturnsSchema }),
  });
}

export function addCashflow(projectId: string, body: CashflowInput): Promise<ProjectReturns> {
  return apiRequest(`/portfolio/projects/${projectId}/cashflows`, {
    method: "POST",
    body,
    schema: returnsSchema,
  });
}

export function deleteCashflow(id: string): Promise<ProjectReturns> {
  return apiRequest(`/portfolio/cashflows/${id}`, { method: "DELETE", schema: returnsSchema });
}

export function saveExitPlan(projectId: string, body: ExitPlan): Promise<ProjectReturns> {
  return apiRequest(`/portfolio/projects/${projectId}/exit-plan`, {
    method: "PUT",
    body,
    schema: returnsSchema,
  });
}
