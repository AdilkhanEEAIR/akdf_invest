import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  askedQuestionSchema,
  ownQuestionSchema,
  ownQuestionsSchema,
  questionCodeSchema,
  staffQuestionSchema,
  staffQuestionsSchema,
  type AskedQuestion,
  type OwnQuestion,
  type StaffQuestion,
  type StaffQuestions,
} from "../model/schema";

export interface QuestionInput {
  question: string;
  locale: string;
}

export const questionKeys = {
  mine: () => ["support-questions", "mine"] as const,
  byCode: (code: string) => ["support-questions", "code", code] as const,
  staff: () => ["support-questions", "staff"] as const,
  staffPage: (handled: boolean, page: number) =>
    [...questionKeys.staff(), { handled, page }] as const,
};

export async function askAsGuest(input: QuestionInput): Promise<string> {
  const { code } = await apiRequest("/assistant/questions", {
    method: "POST",
    body: input,
    schema: questionCodeSchema,
  });
  return code;
}

export function askAsApplicant(input: QuestionInput): Promise<OwnQuestion> {
  return apiRequest("/assistant/my-questions", {
    method: "POST",
    body: input,
    schema: ownQuestionSchema,
  });
}

export function readQuestion(code: string): Promise<AskedQuestion> {
  return apiRequest("/assistant/questions/read", {
    method: "POST",
    body: { code },
    schema: askedQuestionSchema,
  });
}

export function useQuestionByCode(code: string) {
  return useQuery({
    queryKey: questionKeys.byCode(code),
    queryFn: () => readQuestion(code),
    enabled: code !== "",
  });
}

export async function fetchMyQuestions(): Promise<OwnQuestion[]> {
  return (await apiRequest("/assistant/my-questions", { schema: ownQuestionsSchema })).items;
}

export function useMyQuestions() {
  return useQuery({
    queryKey: questionKeys.mine(),
    queryFn: fetchMyQuestions,
    refetchOnMount: "always",
  });
}

export function fetchStaffQuestions(handled: boolean, page: number): Promise<StaffQuestions> {
  const query = new URLSearchParams({ handled: String(handled), page: String(page) });
  return apiRequest(`/support/questions?${query.toString()}`, { schema: staffQuestionsSchema });
}

export function useStaffQuestions(handled: boolean, page: number, enabled = true) {
  return useQuery({
    queryKey: questionKeys.staffPage(handled, page),
    queryFn: () => fetchStaffQuestions(handled, page),
    enabled,
  });
}

export function answerQuestion(id: string, answer: string): Promise<StaffQuestion> {
  return apiRequest(`/support/questions/${id}/answer`, {
    method: "POST",
    body: { answer },
    schema: staffQuestionSchema,
  });
}

export function closeQuestion(id: string): Promise<StaffQuestion> {
  return apiRequest(`/support/questions/${id}/close`, {
    method: "POST",
    schema: staffQuestionSchema,
  });
}
