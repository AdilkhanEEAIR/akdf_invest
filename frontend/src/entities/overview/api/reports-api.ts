import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { API_PREFIX, apiRequest } from "@/shared/api";
import {
  managementReportsSchema,
  packListSchema,
  packSchema,
  type ManagementPack,
} from "../model/reports";
import { overviewKeys, periodSearch, type OverviewPeriod } from "./overview-api";

export const packsKey = [...overviewKeys.all, "packs"] as const;

export function useManagementReports(period: OverviewPeriod) {
  const locale = useLocale();
  return useQuery({
    queryKey: [...overviewKeys.all, "reports", period, locale],
    queryFn: () =>
      apiRequest(`/overview/reports${periodSearch(period)}`, { schema: managementReportsSchema }),
  });
}

export function usePacks() {
  return useQuery({
    queryKey: packsKey,
    queryFn: () => apiRequest("/overview/packs", { schema: packListSchema }),
  });
}

export function makePack(pack: Pick<ManagementPack, "month" | "locale">): Promise<ManagementPack> {
  return apiRequest("/overview/packs", { method: "POST", body: pack, schema: packSchema });
}

export function packUrl(id: string, kind: "xlsx" | "pptx"): string {
  return `${API_PREFIX}/overview/packs/${id}/${kind}`;
}
