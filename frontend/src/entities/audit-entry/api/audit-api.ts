import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { auditPageSchema, type AuditPage } from "../model/schema";

export interface AuditFilters {
  actor_id: string;
  action: string;
  entity_type: string;
  date_from: string;
  date_to: string;
  page: number;
}

export const auditKeys = {
  list: (filters: AuditFilters) => ["admin-audit", filters] as const,
};

export function fetchAudit(filters: AuditFilters): Promise<AuditPage> {
  const params = new URLSearchParams({ page: String(filters.page), page_size: "25" });
  for (const key of ["actor_id", "action", "entity_type", "date_from", "date_to"] as const) {
    if (filters[key]) {
      params.set(key, filters[key]);
    }
  }
  return apiRequest(`/admin/audit?${params.toString()}`, { schema: auditPageSchema });
}

export function useAudit(filters: AuditFilters) {
  return useQuery({
    queryKey: auditKeys.list(filters),
    queryFn: () => fetchAudit(filters),
    placeholderData: keepPreviousData,
  });
}
