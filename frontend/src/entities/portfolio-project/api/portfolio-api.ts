import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  ownProjectListSchema,
  projectDetailSchema,
  projectPageSchema,
  publicPortfolioSchema,
  summarySchema,
  type MetricKind,
} from "../model/schema";

export interface MetricInput {
  period: string;
  metric: MetricKind;
  plan_value: number | null;
  fact_value: number | null;
}

export const portfolioKeys = {
  all: ["portfolio"] as const,
  projects: ["portfolio", "projects"] as const,
  project: (id: string) => ["portfolio", "project", id] as const,
  summary: ["portfolio", "summary"] as const,
  own: ["portfolio", "own"] as const,
  public: ["portfolio", "public"] as const,
};

export function fetchProjects() {
  return apiRequest("/portfolio/projects?page_size=100", { schema: projectPageSchema });
}

export function fetchProject(id: string) {
  return apiRequest(`/portfolio/projects/${id}`, { schema: projectDetailSchema });
}

export function fetchSummary() {
  return apiRequest("/portfolio/summary", { schema: summarySchema });
}

export function fetchPublicPortfolio() {
  return apiRequest("/public/portfolio", { schema: publicPortfolioSchema });
}

export function saveMetrics(id: string, items: MetricInput[]) {
  return apiRequest(`/portfolio/projects/${id}/metrics`, {
    method: "PUT",
    body: { items },
    schema: projectDetailSchema,
  });
}

export function exitProject(id: string, body: { exited_at: string; exit_note: string }) {
  return apiRequest(`/portfolio/projects/${id}/exit`, {
    method: "POST",
    body,
    schema: projectDetailSchema,
  });
}

export function useProjects() {
  return useQuery({ queryKey: portfolioKeys.projects, queryFn: fetchProjects });
}

export function useProject(id: string) {
  return useQuery({ queryKey: portfolioKeys.project(id), queryFn: () => fetchProject(id) });
}

export function useSummary() {
  return useQuery({ queryKey: portfolioKeys.summary, queryFn: fetchSummary });
}

export function usePublicPortfolio() {
  return useQuery({ queryKey: portfolioKeys.public, queryFn: fetchPublicPortfolio });
}

export function useOwnProjects(enabled = true) {
  return useQuery({
    queryKey: portfolioKeys.own,
    queryFn: () => apiRequest("/portfolio/my-projects", { schema: ownProjectListSchema }),
    enabled,
  });
}
