import { z } from "zod";
import { apiRequest, apiUpload } from "@/shared/api";

export const chatAnswerSchema = z.object({
  answer: z.string(),
  citations: z.array(z.string()),
  in_scope: z.boolean(),
  needs_person: z.boolean(),
});

export type ChatAnswer = z.infer<typeof chatAnswerSchema>;

export const attachmentSchema = z.object({
  name: z.string(),
  text: z.string(),
  chars: z.number(),
  truncated: z.boolean(),
});

export type Attachment = z.infer<typeof attachmentSchema>;

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const HISTORY_LIMIT = 6;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const FILE_EXTENSIONS = [".pdf", ".docx"] as const;

export function isAllowedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return FILE_EXTENSIONS.some((extension) => name.endsWith(extension));
}

export function askAssistant(
  message: string,
  history: ChatTurn[],
  locale: string,
  document: Attachment | null = null,
): Promise<ChatAnswer> {
  return apiRequest("/assistant/chat", {
    method: "POST",
    body: {
      message,
      history: history.slice(-HISTORY_LIMIT),
      ...(document ? { document: { name: document.name, text: document.text } } : {}),
    },
    schema: chatAnswerSchema,
    locale,
  });
}

export function readDocument(file: File): Promise<Attachment> {
  const form = new FormData();
  form.append("file", file);
  return apiUpload("/assistant/document", { schema: attachmentSchema, form });
}
