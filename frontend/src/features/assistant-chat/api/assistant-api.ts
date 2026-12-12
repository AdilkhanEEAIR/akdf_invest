import { z } from "zod";
import { apiRequest } from "@/shared/api";

export const chatAnswerSchema = z.object({
  answer: z.string(),
  citations: z.array(z.string()),
  in_scope: z.boolean(),
});

export type ChatAnswer = z.infer<typeof chatAnswerSchema>;

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const HISTORY_LIMIT = 6;

export function askAssistant(
  message: string,
  history: ChatTurn[],
  locale: string,
): Promise<ChatAnswer> {
  return apiRequest("/assistant/chat", {
    method: "POST",
    body: { message, history: history.slice(-HISTORY_LIMIT) },
    schema: chatAnswerSchema,
    locale,
  });
}
