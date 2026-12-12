import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { infoRequestListSchema, infoRequestSchema, type InfoRequest } from "../model/schema";

export const infoRequestKeys = {
  list: (applicationId: string) => ["info-requests", applicationId] as const,
};

const base = (applicationId: string) => `/applications/${applicationId}/info-requests`;

export async function fetchInfoRequests(applicationId: string): Promise<InfoRequest[]> {
  return (await apiRequest(base(applicationId), { schema: infoRequestListSchema })).items;
}

export function createInfoRequest(
  applicationId: string,
  payload: { message: string; due_at?: string },
): Promise<InfoRequest> {
  return apiRequest(base(applicationId), {
    method: "POST",
    body: payload,
    schema: infoRequestSchema,
  });
}

export function respondToInfoRequest(
  applicationId: string,
  requestId: string,
  responseMessage: string,
): Promise<InfoRequest> {
  return apiRequest(`${base(applicationId)}/${requestId}/respond`, {
    method: "POST",
    body: { response_message: responseMessage },
    schema: infoRequestSchema,
  });
}

export function cancelInfoRequest(applicationId: string, requestId: string): Promise<InfoRequest> {
  return apiRequest(`${base(applicationId)}/${requestId}/cancel`, {
    method: "POST",
    schema: infoRequestSchema,
  });
}

export function useInfoRequests(applicationId: string) {
  return useQuery({
    queryKey: infoRequestKeys.list(applicationId),
    queryFn: () => fetchInfoRequests(applicationId),
  });
}
