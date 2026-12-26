import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest } from "@/shared/api";
import {
  letterPageSchema,
  letterSchema,
  type Letter,
  type LetterDirection,
  type LetterPage,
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
