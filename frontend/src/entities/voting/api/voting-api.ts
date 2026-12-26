import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  reasonSchema,
  votingSchema,
  type RejectionReason,
  type VotePayload,
  type Voting,
} from "../model/schema";

export const votingKeys = {
  detail: (applicationId: string) => ["voting", applicationId] as const,
  reasons: (locale: string) => ["references", "rejection-reasons", locale] as const,
};

export function fetchVoting(applicationId: string): Promise<Voting> {
  return apiRequest(`/applications/${applicationId}/voting`, { schema: votingSchema });
}

export function useVoting(applicationId: string) {
  return useQuery({
    queryKey: votingKeys.detail(applicationId),
    queryFn: () => fetchVoting(applicationId),
  });
}

export function castVote(applicationId: string, body: VotePayload): Promise<Voting> {
  return apiRequest(`/applications/${applicationId}/votes`, {
    method: "POST",
    body,
    schema: votingSchema,
  });
}

export function addDissent(applicationId: string, position: number, text: string): Promise<Voting> {
  return apiRequest(`/applications/${applicationId}/voting/${String(position)}/dissent`, {
    method: "POST",
    body: { text },
    schema: votingSchema,
  });
}

export function returnToAnalyst(applicationId: string, reason: string) {
  return apiRequest(`/applications/${applicationId}/return`, {
    method: "POST",
    body: { reason },
    schema: z.object({ id: z.string(), status: z.string() }),
  });
}

export async function fetchRejectionReasons(locale: string): Promise<RejectionReason[]> {
  return (
    await apiRequest("/references/rejection-reasons", {
      schema: z.object({ items: z.array(reasonSchema) }),
      locale,
    })
  ).items;
}

export function useRejectionReasons(locale: string) {
  return useQuery({
    queryKey: votingKeys.reasons(locale),
    queryFn: () => fetchRejectionReasons(locale),
    staleTime: Infinity,
  });
}
