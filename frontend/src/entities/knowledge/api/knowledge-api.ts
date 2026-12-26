import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  articleSchema,
  articlesSchema,
  openQuestionsSchema,
  type Article,
  type ArticleInput,
  type OpenQuestions,
} from "../model/schema";

export const knowledgeKeys = {
  all: ["knowledge"] as const,
  articles: () => [...knowledgeKeys.all, "articles"] as const,
  questions: () => [...knowledgeKeys.all, "questions"] as const,
  questionsPage: (page: number) => [...knowledgeKeys.questions(), page] as const,
};

export async function fetchArticles(): Promise<Article[]> {
  return (await apiRequest("/admin/knowledge/articles", { schema: articlesSchema })).items;
}

export function useArticles() {
  return useQuery({ queryKey: knowledgeKeys.articles(), queryFn: fetchArticles });
}

export function createArticle(input: ArticleInput): Promise<Article> {
  return apiRequest("/admin/knowledge/articles", {
    method: "POST",
    body: input,
    schema: articleSchema,
  });
}

export function changeArticle(article: Article, input: ArticleInput): Promise<Article> {
  return apiRequest(`/admin/knowledge/articles/${article.id}`, {
    method: "PUT",
    body: { ...input, version: article.version },
    schema: articleSchema,
  });
}

export function deleteArticle(id: string): Promise<undefined> {
  return apiRequest(`/admin/knowledge/articles/${id}`, {
    method: "DELETE",
    schema: z.undefined(),
  });
}

export function fetchOpenQuestions(page: number): Promise<OpenQuestions> {
  return apiRequest(`/admin/knowledge/questions?page=${String(page)}`, {
    schema: openQuestionsSchema,
  });
}

export function useOpenQuestions(page: number) {
  return useQuery({
    queryKey: knowledgeKeys.questionsPage(page),
    queryFn: () => fetchOpenQuestions(page),
  });
}

export function handleOpenQuestion(id: string): Promise<undefined> {
  return apiRequest(`/admin/knowledge/questions/${id}/handled`, {
    method: "POST",
    schema: z.undefined(),
  });
}
