import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  applicationPageSchema,
  applicationSchema,
  statusHistorySchema,
  type Application,
  type StatusHistoryEntry,
  type ApplicationPage,
  type ApplicationUpdatePayload,
} from "../model/schema";
import { applicationKeys } from "./keys";

export function fetchApplication(id: string): Promise<Application> {
  return apiRequest(`/applications/${id}`, { schema: applicationSchema });
}

export function createApplication(): Promise<Application> {
  return apiRequest("/applications", { method: "POST", schema: applicationSchema });
}

export function updateApplication(
  id: string,
  payload: ApplicationUpdatePayload,
): Promise<Application> {
  return apiRequest(`/applications/${id}`, {
    method: "PATCH",
    body: payload,
    schema: applicationSchema,
  });
}

export function useApplication(id: string) {
  return useQuery({ queryKey: applicationKeys.detail(id), queryFn: () => fetchApplication(id) });
}

export function submitApplication(id: string, consentAccepted: boolean): Promise<Application> {
  return apiRequest(`/applications/${id}/submit`, {
    method: "POST",
    body: { consent_accepted: consentAccepted },
    schema: applicationSchema,
  });
}

export const APPLICANT_PAGE_SIZE = 50;

export function fetchApplications(page: number): Promise<ApplicationPage> {
  return apiRequest(`/applications?page=${String(page)}&page_size=${String(APPLICANT_PAGE_SIZE)}`, {
    schema: applicationPageSchema,
  });
}

export function useApplications(page = 1) {
  return useQuery({ queryKey: applicationKeys.list(page), queryFn: () => fetchApplications(page) });
}

export function withdrawApplication(id: string, reason: string | null): Promise<Application> {
  return apiRequest(`/applications/${id}/withdraw`, {
    method: "POST",
    body: reason ? { reason } : {},
    schema: applicationSchema,
  });
}

export async function fetchApplicationHistory(id: string): Promise<StatusHistoryEntry[]> {
  return (await apiRequest(`/applications/${id}/history`, { schema: statusHistorySchema })).items;
}

export function useApplicationHistory(id: string) {
  return useQuery({
    queryKey: applicationKeys.history(id),
    queryFn: () => fetchApplicationHistory(id),
  });
}
