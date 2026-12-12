import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { fundConditionsSchema, type FundConditions } from "../model/schema";

export const fundProfileKeys = {
  conditions: (locale: string) => ["fund-profile", "conditions", locale] as const,
};

export function fetchFundConditions(locale: string): Promise<FundConditions> {
  return apiRequest("/fund/conditions", { schema: fundConditionsSchema, locale });
}

export function useFundConditions(locale: string) {
  return useQuery({
    queryKey: fundProfileKeys.conditions(locale),
    queryFn: () => fetchFundConditions(locale),
  });
}
