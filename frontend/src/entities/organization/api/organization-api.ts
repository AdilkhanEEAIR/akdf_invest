import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import type { OrganizationUpdatePayload } from "../model/fields-schema";
import { organizationSchema, type Organization, type Ownership } from "../model/schema";
import { organizationKeys } from "./keys";

export function fetchMyOrganization(): Promise<Organization> {
  return apiRequest("/organizations/me", { schema: organizationSchema });
}

export function updateMyOrganization(
  payload: OrganizationUpdatePayload & Partial<Ownership>,
): Promise<Organization> {
  return apiRequest("/organizations/me", {
    method: "PATCH",
    body: payload,
    schema: organizationSchema,
  });
}

export function useMyOrganization() {
  return useQuery({ queryKey: organizationKeys.mine(), queryFn: fetchMyOrganization });
}
