import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { mailPageSchema, type MailPage } from "../model/schema";

export interface MailFilters {
  status: string;
  template: string;
  page: number;
}

function fetchMail(filters: MailFilters): Promise<MailPage> {
  const params = new URLSearchParams({ page: String(filters.page), page_size: "25" });
  for (const key of ["status", "template"] as const) {
    if (filters[key]) {
      params.set(key, filters[key]);
    }
  }
  return apiRequest(`/admin/mail?${params.toString()}`, { schema: mailPageSchema });
}

export function useMailLog(filters: MailFilters) {
  return useQuery({
    queryKey: ["admin-mail", filters],
    queryFn: () => fetchMail(filters),
    placeholderData: keepPreviousData,
  });
}
