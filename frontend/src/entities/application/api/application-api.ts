import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  applicationPageSchema,
  applicationSchema,
  inviteLinkSchema,
  boardQueueSchema,
  pipelineSchema,
  relatedSchema,
  stagesSchema,
  statusHistorySchema,
  taskListSchema,
  type Application,
  type InviteLink,
  type StatusHistoryEntry,
  type ApplicationPage,
  type BoardQueue,
  type Pipeline,
  type Related,
  type Stages,
  type TaskList,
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

export const APPLICATION_REFRESH_MS = 3000;

export function useApplication(id: string) {
  return useQuery({
    queryKey: applicationKeys.detail(id),
    queryFn: () => fetchApplication(id),
    refetchInterval: (query) =>
      query.state.data?.status === "submitted" ? APPLICATION_REFRESH_MS : false,
  });
}

export function submitApplication(id: string, consentAccepted: boolean): Promise<Application> {
  return apiRequest(`/applications/${id}/submit`, {
    method: "POST",
    body: { consent_accepted: consentAccepted },
    schema: applicationSchema,
  });
}

export const APPLICANT_PAGE_SIZE = 50;

export interface ApplicationQuery {
  page?: number;
  page_size?: number;
  status?: string;
  sector_id?: string;
  region_id?: string;
  assigned_analyst_id?: string;
  rule_overall?: string;
  overdue?: boolean;
  stage?: string;
  stage_overdue?: boolean;
  in_work?: boolean;
  unassigned?: boolean;
  rejection_reason?: string;
  submitted_from?: string;
  submitted_to?: string;
  decided_from?: string;
  decided_to?: string;
  q?: string;
  sort?: string;
}

export function toSearch(query: ApplicationQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "" && value !== false) {
      params.set(key, String(value));
    }
  }
  return params.toString();
}

export function fetchApplications(query: ApplicationQuery): Promise<ApplicationPage> {
  return apiRequest(`/applications?${toSearch(query)}`, { schema: applicationPageSchema });
}

export function useApplications(
  query: ApplicationQuery = { page_size: APPLICANT_PAGE_SIZE },
  enabled = true,
) {
  return useQuery({
    queryKey: applicationKeys.list(query),
    queryFn: () => fetchApplications(query),
    enabled,
  });
}

export function fetchPipeline(mine: boolean): Promise<Pipeline> {
  return apiRequest(`/applications/pipeline${mine ? "?mine=true" : ""}`, {
    schema: pipelineSchema,
  });
}

export function usePipeline(mine: boolean) {
  return useQuery({ queryKey: applicationKeys.pipeline(mine), queryFn: () => fetchPipeline(mine) });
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

export function assignApplication(id: string): Promise<Application> {
  return apiRequest(`/applications/${id}/assign`, { method: "POST", schema: applicationSchema });
}

export function sendToCommittee(id: string): Promise<Application> {
  return apiRequest(`/applications/${id}/send-to-committee`, {
    method: "POST",
    schema: applicationSchema,
  });
}

export function fetchStages(id: string): Promise<Stages> {
  return apiRequest(`/applications/${id}/stages`, { schema: stagesSchema });
}

export function useStages(id: string, enabled = true) {
  return useQuery({
    queryKey: applicationKeys.stages(id),
    queryFn: () => fetchStages(id),
    enabled,
  });
}

export function fetchRelated(id: string): Promise<Related> {
  return apiRequest(`/applications/${id}/related`, { schema: relatedSchema });
}

export function useRelated(id: string, locale: string) {
  return useQuery({
    queryKey: applicationKeys.related(id, locale),
    queryFn: () => fetchRelated(id),
  });
}

export function advanceStage(
  id: string,
  version: number,
  note: string | null,
): Promise<Application> {
  return apiRequest(`/applications/${id}/stages/advance`, {
    method: "POST",
    body: { version, note },
    schema: applicationSchema,
  });
}

export function returnStage(id: string, version: number, note: string): Promise<Application> {
  return apiRequest(`/applications/${id}/stages/return`, {
    method: "POST",
    body: { version, note },
    schema: applicationSchema,
  });
}

export function fetchBoardQueue(): Promise<BoardQueue> {
  return apiRequest("/applications/queue", { schema: boardQueueSchema });
}

export function useBoardQueue(enabled = true) {
  return useQuery({ queryKey: applicationKeys.queue(), queryFn: fetchBoardQueue, enabled });
}

export function fetchTasks(): Promise<TaskList> {
  return apiRequest("/tasks", { schema: taskListSchema });
}

export function useTasks(enabled = true) {
  return useQuery({ queryKey: applicationKeys.tasks(), queryFn: fetchTasks, enabled });
}

export function createWalkIn(organization: object): Promise<Application> {
  return apiRequest("/applications/walk-in", {
    method: "POST",
    body: { organization },
    schema: applicationSchema,
  });
}

export function inviteCompany(id: string): Promise<InviteLink> {
  return apiRequest(`/applications/${id}/invite`, { method: "POST", schema: inviteLinkSchema });
}
