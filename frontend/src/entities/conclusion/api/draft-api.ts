import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  conclusionDraftSchema,
  draftStartedSchema,
  isDraftBusy,
  type ConclusionDraftView,
} from "../model/draft-schema";
import { conclusionKeys } from "./conclusion-api";

const POLL_MS = 2000;

export function fetchConclusionDraft(applicationId: string): Promise<ConclusionDraftView> {
  return apiRequest(`/applications/${applicationId}/conclusion-draft`, {
    schema: conclusionDraftSchema,
  });
}

export function requestConclusionDraft(applicationId: string): Promise<{ job_id: string }> {
  return apiRequest(`/applications/${applicationId}/conclusion-draft`, {
    method: "POST",
    schema: draftStartedSchema,
  });
}

export function useConclusionDraft(applicationId: string) {
  return useQuery({
    queryKey: conclusionKeys.draft(applicationId),
    queryFn: () => fetchConclusionDraft(applicationId),
    refetchInterval: (query) => (isDraftBusy(query.state.data) ? POLL_MS : false),
  });
}
