import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  adminProfileSchema,
  fundConditionsSchema,
  type AdminProfile,
  type FundConditions,
  type ProfileConfig,
  type RulesText,
} from "../model/schema";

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

export const adminProfileKey = ["admin-fund-profile"] as const;

export interface ProfileSave {
  version: number;
  name: string;
  config: ProfileConfig;
  rules_text: RulesText;
}

export function fetchAdminProfile(): Promise<AdminProfile> {
  return apiRequest("/admin/fund-profile", { schema: adminProfileSchema });
}

export function saveAdminProfile(body: ProfileSave): Promise<AdminProfile> {
  return apiRequest("/admin/fund-profile", { method: "PUT", body, schema: adminProfileSchema });
}

export function useAdminProfile() {
  return useQuery({ queryKey: adminProfileKey, queryFn: fetchAdminProfile });
}
