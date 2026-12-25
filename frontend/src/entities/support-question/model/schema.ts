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

export const questionCodeSchema = z.object({ code: z.string() });

export const QUESTION_MIN_LENGTH = 10;
export const QUESTION_MAX_LENGTH = 1000;
