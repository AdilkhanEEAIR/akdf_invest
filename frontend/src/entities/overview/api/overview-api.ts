import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { API_PREFIX, apiRequest } from "@/shared/api";
import { overviewSchema, type Overview } from "../model/schema";

export interface OverviewPeriod {
  date_from: string;
  date_to: string;
}

export const overviewKeys = {
  all: ["overview"] as const,
  period: (period: OverviewPeriod | null, locale: string) =>
    [...overviewKeys.all, period, locale] as const,
};

export function periodSearch(period: OverviewPeriod | null): string {
  return period ? `?${new URLSearchParams({ ...period }).toString()}` : "";
}

export function overviewExportUrl(period: OverviewPeriod, locale: string): string {
  return `${API_PREFIX}/overview/export${periodSearch(period)}&locale=${locale}`;
}

export function fetchOverview(period: OverviewPeriod | null): Promise<Overview> {
  return apiRequest(`/overview${periodSearch(period)}`, { schema: overviewSchema });
}

export function useOverview(period: OverviewPeriod | null) {
  const locale = useLocale();
  return useQuery({
    queryKey: overviewKeys.period(period, locale),
    queryFn: () => fetchOverview(period),
  });
}
