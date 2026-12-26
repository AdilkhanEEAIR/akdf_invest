import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  projectQuestionListSchema,
  projectQuestionSchema,
  type ProjectQuestion,
} from "../model/schema";

export const projectQuestionKeys = {
  list: (applicationId: string) => ["project-questions", applicationId] as const,
};

export function useProjectQuestions(applicationId: string) {
  return useQuery({
    queryKey: projectQuestionKeys.list(applicationId),
    queryFn: () =>
      apiRequest(`/applications/${applicationId}/project-questions`, {
        schema: projectQuestionListSchema,
      }),
  });
}

export function askAboutProject(applicationId: string, question: string): Promise<ProjectQuestion> {
  return apiRequest(`/applications/${applicationId}/project-questions`, {
    method: "POST",
    body: { question },
    schema: projectQuestionSchema,
  });
}
