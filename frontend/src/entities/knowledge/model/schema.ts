import { z } from "zod";

export const articleLanguages = ["ru", "ky", "en"] as const;
export type ArticleLanguage = (typeof articleLanguages)[number];

const articleTextSchema = z.object({ question: z.string(), answer: z.string() });

export const articleSchema = z.object({
  id: z.string(),
  texts: z.object({ ru: articleTextSchema, ky: articleTextSchema, en: articleTextSchema }),
  source_title: z.string(),
  source_url: z.string(),
  checked_on: z.string().nullable(),
  review_due_on: z.string().nullable(),
  status: z.enum(["draft", "published"]),
  is_overdue: z.boolean(),
  version: z.number(),
  updated_at: z.string(),
  updated_by: z.string().nullable(),
});

export const articlesSchema = z.object({ items: z.array(articleSchema) });

export const openQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  locale: z.enum(articleLanguages),
  outcome: z.enum(["answered", "no_answer", "off_topic", "unavailable"]),
  rating: z.enum(["up", "down"]).nullable(),
  created_at: z.string(),
});

export const openQuestionsSchema = z.object({
  items: z.array(openQuestionSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export type Article = z.infer<typeof articleSchema>;
export type ArticleStatus = Article["status"];
export type OpenQuestion = z.infer<typeof openQuestionSchema>;
export type OpenQuestions = z.infer<typeof openQuestionsSchema>;

export type ArticleInput = Pick<
  Article,
  "texts" | "source_title" | "source_url" | "checked_on" | "review_due_on" | "status"
>;
