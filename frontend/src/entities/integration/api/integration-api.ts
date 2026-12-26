import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  companyCheckListSchema,
  exchangePageSchema,
  systemListSchema,
  type CompanyCheck,
  type CompanyCheckList,
  type ExchangePage,
  type ExternalSystem,
  type SystemList,
} from "../model/schema";

export const integrationKeys = {
  all: ["integrations"] as const,
  checks: (applicationId: string) => [...integrationKeys.all, "checks", applicationId] as const,
  systems: () => [...integrationKeys.all, "systems"] as const,
  exchanges: (system: string, page: number) =>
    [...integrationKeys.all, "exchanges", { system, page }] as const,
};

export function useCompanyChecks(applicationId: string) {
  return useQuery({
    queryKey: integrationKeys.checks(applicationId),
    queryFn: (): Promise<CompanyCheckList> =>
      apiRequest(`/applications/${applicationId}/company-checks`, {
        schema: companyCheckListSchema,
      }),
  });
}

export function requestCompanyCheck(
  applicationId: string,
  system: CompanyCheck["system"],
): Promise<CompanyCheckList> {
  return apiRequest(`/applications/${applicationId}/company-checks`, {
    method: "POST",
    body: { system },
    schema: companyCheckListSchema,
  });
}

export function useSystems() {
  return useQuery({
    queryKey: integrationKeys.systems(),
    queryFn: (): Promise<SystemList> =>
      apiRequest("/admin/integrations", { schema: systemListSchema }),
  });
}

export function switchSystem(system: ExternalSystem, enabled: boolean): Promise<SystemList> {
  return apiRequest(`/admin/integrations/${system}`, {
    method: "PUT",
    body: { is_enabled: enabled },
    schema: systemListSchema,
  });
}

export function checkSystem(system: ExternalSystem): Promise<SystemList> {
  return apiRequest(`/admin/integrations/${system}/check`, {
    method: "POST",
    schema: systemListSchema,
  });
}

export function useExchanges(system: ExternalSystem | "", page: number) {
  return useQuery({
    queryKey: integrationKeys.exchanges(system, page),
    queryFn: (): Promise<ExchangePage> => {
      const query = new URLSearchParams({ page: String(page), ...(system ? { system } : {}) });
      return apiRequest(`/admin/integrations/exchanges?${query.toString()}`, {
        schema: exchangePageSchema,
      });
    },
    placeholderData: keepPreviousData,
  });
}
