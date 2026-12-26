import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest } from "@/shared/api";
import {
  candidatesSchema,
  meetingListSchema,
  meetingSchema,
  type Meeting,
  type MeetingWrite,
} from "../model/schema";

export const meetingKeys = {
  all: ["meetings"] as const,
  list: ["meetings", "list"] as const,
  detail: (id: string) => ["meetings", "detail", id] as const,
  candidates: (id: string | null) => ["meetings", "candidates", id] as const,
};

export function useMeetings() {
  return useQuery({
    queryKey: meetingKeys.list,
    queryFn: () => apiRequest("/meetings", { schema: meetingListSchema }),
  });
}

export function useMeeting(id: string) {
  return useQuery({
    queryKey: meetingKeys.detail(id),
    queryFn: () => apiRequest(`/meetings/${id}`, { schema: meetingSchema }),
  });
}

export function useMeetingCandidates(id: string | null) {
  return useQuery({
    queryKey: meetingKeys.candidates(id),
    queryFn: () =>
      apiRequest(`/meetings/candidates${id ? `?meeting_id=${id}` : ""}`, {
        schema: candidatesSchema,
      }),
  });
}

export function saveMeeting(id: string | null, body: MeetingWrite): Promise<Meeting> {
  return apiRequest(id ? `/meetings/${id}` : "/meetings", {
    method: id ? "PUT" : "POST",
    body,
    schema: meetingSchema,
  });
}

export function finishMeeting(id: string, action: "hold" | "cancel"): Promise<Meeting> {
  return apiRequest(`/meetings/${id}/${action}`, { method: "POST", schema: meetingSchema });
}

export function meetingFileUrl(id: string, kind: "agenda" | "protocol", locale: string): string {
  return `${API_PREFIX}/meetings/${id}/files/${kind}?locale=${locale}`;
}

export function extractUrl(id: string, applicationId: string, locale: string): string {
  return `${API_PREFIX}/meetings/${id}/extracts/${applicationId}?locale=${locale}`;
}
