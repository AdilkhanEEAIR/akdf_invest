import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import type { OrganizationUpdatePayload } from "../model/fields-schema";
import { organizationSchema, type Organization, type Ownership } from "../model/schema";
import { organizationKeys } from "./keys";

export function fetchMyOrganization(): Promise<Organization> {
  return apiRequest("/organizations/me", { schema: organizationSchema });
}

export type CompanyPayload = OrganizationUpdatePayload & Partial<Ownership>;

export function updateMyOrganization(payload: CompanyPayload): Promise<Organization> {
  return apiRequest("/organizations/me", {
    method: "PATCH",
    body: payload,
    schema: organizationSchema,
  });
}

export function useCompany(applicationId: string | null) {
  return useQuery({
    queryKey: applicationId
      ? organizationKeys.ofApplication(applicationId)
      : organizationKeys.mine(),
    queryFn: () =>
      applicationId
        ? apiRequest(`/applications/${applicationId}/company`, { schema: organizationSchema })
        : fetchMyOrganization(),
  });
}

export function updateCompany(
  applicationId: string | null,
  payload: CompanyPayload,
): Promise<Organization> {
  return applicationId
    ? apiRequest(`/applications/${applicationId}/company`, {
        method: "PATCH",
        body: payload,
        schema: organizationSchema,
      })
    : updateMyOrganization(payload);
}

export function useMyOrganization() {
  return useQuery({ queryKey: organizationKeys.mine(), queryFn: fetchMyOrganization });
}
