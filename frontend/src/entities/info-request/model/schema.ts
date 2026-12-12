import { z } from "zod";

export const infoRequestSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  message: z.string(),
  due_at: z.string().nullable(),
  status: z.enum(["open", "answered", "cancelled"]),
  response_message: z.string().nullable(),
  responded_at: z.string().nullable(),
  created_at: z.string(),
});

export const infoRequestListSchema = z.object({ items: z.array(infoRequestSchema) });

export type InfoRequest = z.infer<typeof infoRequestSchema>;
