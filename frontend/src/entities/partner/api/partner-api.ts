import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  publicPartnersSchema,
  staffPartnerSchema,
  staffPartnersSchema,
  type PartnerDecisionInput,
  type PartnerFilters,
  type PartnerGroup,
  type PartnerInput,
  type PublicPartners,
  type StaffPartner,
  type StaffPartners,
} from "../model/schema";

export const partnerKeys = {
  all: ["partners"] as const,
  list: (filters: PartnerFilters, page: number) =>
    [...partnerKeys.all, "public", filters.kind, filters.regionId, page] as const,
  staff: (group: PartnerGroup, page: number) => [...partnerKeys.all, "staff", group, page] as const,
};

export function fetchPartners(filters: PartnerFilters, page: number): Promise<PublicPartners> {
  const query = new URLSearchParams({ page: String(page) });
  if (filters.kind) {
    query.set("kind", filters.kind);
  }
  if (filters.regionId) {
    query.set("region_id", filters.regionId);
  }
  return apiRequest(`/partners?${query.toString()}`, { schema: publicPartnersSchema });
}

export function usePartners(filters: PartnerFilters, page: number) {
  return useQuery({
    queryKey: partnerKeys.list(filters, page),
    queryFn: () => fetchPartners(filters, page),
    placeholderData: keepPreviousData,
  });
}

export function applyAsPartner(input: PartnerInput): Promise<undefined> {
  return apiRequest("/partners", { method: "POST", body: input, schema: z.undefined() });
}

export function fetchStaffPartners(group: PartnerGroup, page: number): Promise<StaffPartners> {
  return apiRequest(`/admin/partners?group=${group}&page=${String(page)}`, {
    schema: staffPartnersSchema,
  });
}

export function useStaffPartners(group: PartnerGroup, page: number, enabled = true) {
  return useQuery({
    queryKey: partnerKeys.staff(group, page),
    queryFn: () => fetchStaffPartners(group, page),
    enabled,
  });
}

export function decideOnPartner(id: string, input: PartnerDecisionInput): Promise<StaffPartner> {
  return apiRequest(`/admin/partners/${id}/decision`, {
    method: "POST",
    body: input,
    schema: staffPartnerSchema,
  });
}
