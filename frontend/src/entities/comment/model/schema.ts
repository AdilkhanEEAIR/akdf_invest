import { z } from "zod";

export const commentSchema = z.object({
  id: z.string(),
  author_id: z.string(),
  author_name: z.string(),
  body: z.string(),
  created_at: z.string(),
});

export const commentListSchema = z.object({ items: z.array(commentSchema) });

export type Comment = z.infer<typeof commentSchema>;
