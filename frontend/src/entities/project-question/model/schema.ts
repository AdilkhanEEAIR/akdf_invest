import { z } from "zod";

const pageRefSchema = z.object({
  document_id: z.string(),
  document_name: z.string(),
  page: z.number(),
});

const statementSchema = pageRefSchema.extend({
  text: z.string().nullable(),
  quote: z.string(),
  is_current: z.boolean(),
});

export const projectQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  author_name: z.string(),
  created_at: z.string(),
  statements: z.array(statementSchema),
  viewed: z.array(pageRefSchema),
  unread: z.array(z.string()),
  hidden: z.number(),
});

export const projectQuestionListSchema = z.object({
  items: z.array(projectQuestionSchema),
  has_text: z.boolean(),
});

export type ProjectQuestion = z.infer<typeof projectQuestionSchema>;
export type ProjectQuestionList = z.infer<typeof projectQuestionListSchema>;
export type PageRef = z.infer<typeof pageRefSchema>;

export function viewedPages(viewed: PageRef[]): { name: string; pages: number[] }[] {
  const byDocument = new Map<string, { name: string; pages: number[] }>();
  for (const ref of viewed) {
    const known = byDocument.get(ref.document_id) ?? { name: ref.document_name, pages: [] };
    known.pages.push(ref.page);
    byDocument.set(ref.document_id, known);
  }
  return [...byDocument.values()].map(({ name, pages }) => ({
    name,
    pages: pages.toSorted((left, right) => left - right),
  }));
}
