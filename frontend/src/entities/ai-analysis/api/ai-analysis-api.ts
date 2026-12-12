import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  analysisListSchema,
  comparisonViewSchema,
  isInProgress,
  runStartedSchema,
  type Analysis,
  type AnalysisKind,
  type ComparisonView,
} from "../model/schema";

export const AI_ANALYSIS_REFRESH_MS = 3000;

export const aiAnalysisKeys = {
  list: (applicationId: string) => ["ai-analysis", applicationId] as const,
  comparison: (applicationId: string) => ["ai-analysis", applicationId, "comparison"] as const,
};

export async function fetchAnalyses(applicationId: string): Promise<Analysis[]> {
  return (
    await apiRequest(`/applications/${applicationId}/ai-analysis`, { schema: analysisListSchema })
  ).items;
}

export async function runAnalysis(applicationId: string, kinds: AnalysisKind[]): Promise<string[]> {
  return (
    await apiRequest(`/applications/${applicationId}/ai-analysis/run`, {
      method: "POST",
      body: { kinds },
      schema: runStartedSchema,
    })
  ).job_ids;
}

export function useAnalyses(applicationId: string) {
  return useQuery({
    queryKey: aiAnalysisKeys.list(applicationId),
    queryFn: () => fetchAnalyses(applicationId),
    refetchInterval: (query) =>
      query.state.data?.some((analysis) => isInProgress(analysis)) ? AI_ANALYSIS_REFRESH_MS : false,
  });
}

export function fetchComparison(applicationId: string): Promise<ComparisonView> {
  return apiRequest(`/applications/${applicationId}/comparison`, { schema: comparisonViewSchema });
}

export function useComparison(applicationId: string) {
  return useQuery({
    queryKey: aiAnalysisKeys.comparison(applicationId),
    queryFn: () => fetchComparison(applicationId),
    refetchInterval: (query) =>
      query.state.data?.status === "pending" || query.state.data?.status === "running"
        ? AI_ANALYSIS_REFRESH_MS
        : false,
  });
}
