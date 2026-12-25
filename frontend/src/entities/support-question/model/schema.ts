import { z } from "zod";

export const askedQuestionSchema = z.object({
  question: z.string(),
  status: z.enum(["new", "answered", "closed"]),
  answer: z.string().nullable(),
  created_at: z.string(),
  handled_at: z.string().nullable(),
});

export type AskedQuestion = z.infer<typeof askedQuestionSchema>;

export const ownQuestionSchema = askedQuestionSchema.extend({ id: z.string() });

export type OwnQuestion = z.infer<typeof ownQuestionSchema>;

export const ownQuestionsSchema = z.object({ items: z.array(ownQuestionSchema) });

export const staffQuestionSchema = ownQuestionSchema.extend({
  locale: z.enum(["ru", "ky", "en"]),
  asked_by: z.string().nullable(),
  organization: z.string().nullable(),
  handled_by: z.string().nullable(),
});

export type StaffQuestion = z.infer<typeof staffQuestionSchema>;

export const staffQuestionsSchema = z.object({
  items: z.array(staffQuestionSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
  new_total: z.number(),
});

export type StaffQuestions = z.infer<typeof staffQuestionsSchema>;

export const questionCodeSchema = z.object({ code: z.string() });

export const QUESTION_MIN_LENGTH = 10;
export const QUESTION_MAX_LENGTH = 1000;
export const ANSWER_MIN_LENGTH = 3;
export const ANSWER_MAX_LENGTH = 2000;
