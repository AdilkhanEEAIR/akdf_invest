import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  analysisListSchema,
  isInProgress,
  runStartedSchema,
  type Analysis,
  type AnalysisKind,
} from "../model/schema";

export const AI_ANALYSIS_REFRESH_MS = 3000;

export const aiAnalysisKeys = {
  list: (applicationId: string) => ["ai-analysis", applicationId] as const,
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
