import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  llmCallPageSchema,
  providersOverviewSchema,
  type LlmCallPage,
  type ProvidersOverview,
} from "../model/schema";

export interface CallFilters {
  provider: string;
  task: string;
  outcome: string;
  page: number;
}

export const llmKeys = {
  providers: ["admin-ai", "providers"] as const,
  calls: (filters: CallFilters) => ["admin-ai", "calls", filters] as const,
};

export function fetchProviders(): Promise<ProvidersOverview> {
  return apiRequest("/admin/ai/providers", { schema: providersOverviewSchema });
}

export function fetchCalls(filters: CallFilters): Promise<LlmCallPage> {
  const params = new URLSearchParams({ page: String(filters.page), page_size: "20" });
  for (const key of ["provider", "task", "outcome"] as const) {
    if (filters[key]) {
      params.set(key, filters[key]);
    }
  }
  return apiRequest(`/admin/ai/calls?${params.toString()}`, { schema: llmCallPageSchema });
}

export function useProviders() {
  return useQuery({ queryKey: llmKeys.providers, queryFn: fetchProviders, refetchInterval: 15000 });
}

export function useCalls(filters: CallFilters) {
  return useQuery({
    queryKey: llmKeys.calls(filters),
    queryFn: () => fetchCalls(filters),
    placeholderData: keepPreviousData,
  });
}
