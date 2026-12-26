import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  managedUserSchema,
  resetLinkSchema,
  userPageSchema,
  type ManagedUser,
  type ResetLink,
  type StaffExpertise,
  type StaffRole,
  type UserPage,
} from "../model/schema";

export interface UserFilters {
  q: string;
  role: string;
  is_active: string;
  page: number;
}

export interface NewStaffUser {
  email: string;
  full_name: string;
  role: StaffRole;
  expertise: StaffExpertise | null;
  password: string;
}

export interface UserChange {
  role?: StaffRole;
  expertise?: StaffExpertise;
  is_active?: boolean;
  full_name?: string;
}

export const userKeys = {
  all: ["admin-users"] as const,
  list: (filters: UserFilters) => ["admin-users", filters] as const,
};

export function fetchUsers(filters: UserFilters): Promise<UserPage> {
  const params = new URLSearchParams({ page: String(filters.page), page_size: "20" });
  for (const key of ["q", "role", "is_active"] as const) {
    if (filters[key]) {
      params.set(key, filters[key]);
    }
  }
  return apiRequest(`/admin/users?${params.toString()}`, { schema: userPageSchema });
}

export function createStaffUser(body: NewStaffUser): Promise<ManagedUser> {
  return apiRequest("/admin/users", { method: "POST", body, schema: managedUserSchema });
}

export function changeUser(id: string, body: UserChange): Promise<ManagedUser> {
  return apiRequest(`/admin/users/${id}`, { method: "PATCH", body, schema: managedUserSchema });
}

export function useUsers(filters: UserFilters) {
  return useQuery({
    queryKey: userKeys.list(filters),
    queryFn: () => fetchUsers(filters),
    placeholderData: keepPreviousData,
  });
}

export function resetSecondStep(id: string): Promise<undefined> {
  return apiRequest(`/admin/users/${id}/second-step/reset`, {
    method: "POST",
    schema: z.undefined(),
  });
}

export function createResetLink(id: string): Promise<ResetLink> {
  return apiRequest(`/admin/users/${id}/reset-link`, { method: "POST", schema: resetLinkSchema });
}
