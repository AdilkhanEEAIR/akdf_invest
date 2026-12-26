import { z } from "zod";

export const mailStatuses = ["queued", "sent", "failed", "off"] as const;
export const mailTemplates = [
  "info_request",
  "decision",
  "deadline_reminder",
  "password_reset",
] as const;

const mailMessageSchema = z.object({
  id: z.string(),
  address: z.string(),
  template: z.enum(mailTemplates),
  locale: z.enum(["ru", "ky", "en"]),
  status: z.enum(mailStatuses),
  attempts: z.number(),
  created_at: z.string(),
  sent_at: z.string().nullable(),
  error: z.string().nullable(),
});

export const mailPageSchema = z.object({
  mode: z.enum(["off", "file", "smtp"]),
  items: z.array(mailMessageSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export type MailMessage = z.infer<typeof mailMessageSchema>;
export type MailPage = z.infer<typeof mailPageSchema>;
export type MailStatus = MailMessage["status"];
