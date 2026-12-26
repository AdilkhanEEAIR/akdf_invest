import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest, apiUpload } from "@/shared/api";
import {
  letterExecutionSchema,
  letterPageSchema,
  letterSchema,
  type Letter,
  type LetterDirection,
  type LetterExecution,
  type LetterPage,
  type ReplyTemplate,
} from "../model/schema";

export interface LetterQuery {
  direction?: LetterDirection;
  status?: string;
  q?: string;
  waiting?: boolean;
  overdue?: boolean;
  page?: number;
}

export const letterKeys = {
  all: ["letters"] as const,
  list: (query: LetterQuery) => [...letterKeys.all, "list", query] as const,
  execution: (from: string, to: string) => [...letterKeys.all, "execution", { from, to }] as const,
  one: (id: string) => [...letterKeys.all, "one", id] as const,
};

function fetchLetters(query: LetterQuery): Promise<LetterPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "" && value !== false) {
      params.set(key, String(value));
    }
  }
  return apiRequest(`/letters?${params.toString()}`, { schema: letterPageSchema });
}

export function useLetters(query: LetterQuery, enabled = true) {
  return useQuery({
    queryKey: letterKeys.list(query),
    queryFn: () => fetchLetters(query),
    enabled,
  });
}

export function useLetter(id: string) {
  return useQuery({
    queryKey: letterKeys.one(id),
    queryFn: (): Promise<Letter> => apiRequest(`/letters/${id}`, { schema: letterSchema }),
  });
}

export function letterFileUrl(id: string): string {
  return `${API_PREFIX}/letters/${id}/file`;
}

export interface LetterInput {
  counterparty: string;
  subject: string;
  body: string | null;
  their_number: string | null;
  their_date: string | null;
  application_id: string | null;
}

export type LetterMove =
  | { action: "resolutions"; body: { text: string; due_on: string; executor_ids: string[] } }
  | { action: "file-away"; body: { note: string } }
  | { action: "send"; body: { approver_ids: string[] } }
  | { action: "decide"; body: { decision: "approved" | "returned"; note: string | null } }
  | { action: "mark-sent" }
  | { action: "cancel" };

export function createLetter(direction: LetterDirection, input: LetterInput): Promise<Letter> {
  return apiRequest("/letters", {
    method: "POST",
    body: { direction, ...input },
    schema: letterSchema,
  });
}

export function updateLetter(id: string, input: LetterInput): Promise<Letter> {
  return apiRequest(`/letters/${id}`, { method: "PATCH", body: input, schema: letterSchema });
}

export function uploadLetterFile(id: string, file: File): Promise<Letter> {
  const form = new FormData();
  form.set("file", file);
  return apiUpload(`/letters/${id}/file`, { form, schema: letterSchema });
}

export function moveLetter(id: string, move: LetterMove): Promise<Letter> {
  return apiRequest(`/letters/${id}/${move.action}`, {
    method: "POST",
    ...("body" in move ? { body: move.body } : {}),
    schema: letterSchema,
  });
}

export function replyToLetter(id: string, template: ReplyTemplate): Promise<Letter> {
  return apiRequest(`/letters/${id}/reply`, {
    method: "POST",
    body: { template },
    schema: letterSchema,
  });
}

export function letterWordUrl(id: string): string {
  return `${API_PREFIX}/letters/${id}/word`;
}

export function useLetterExecution(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: letterKeys.execution(from, to),
    queryFn: (): Promise<LetterExecution> =>
      apiRequest(
        `/letters/execution?${new URLSearchParams({ date_from: from, date_to: to }).toString()}`,
        { schema: letterExecutionSchema },
      ),
    enabled,
    placeholderData: keepPreviousData,
  });
}
