import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  askedQuestionSchema,
  ownQuestionSchema,
  ownQuestionsSchema,
  questionCodeSchema,
  type AskedQuestion,
  type OwnQuestion,
} from "../model/schema";

export interface QuestionInput {
  question: string;
  locale: string;
}

export const questionKeys = {
  mine: () => ["support-questions", "mine"] as const,
  byCode: (code: string) => ["support-questions", "code", code] as const,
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
