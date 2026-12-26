import { z } from "zod";

export const eventKinds = ["stage", "decision", "answer", "contact", "exit"] as const;

export const calendarEventSchema = z.object({
  kind: z.enum(eventKinds),
  day: z.string(),
  application_id: z.string(),
  number: z.string().nullable(),
  title: z.string().nullable(),
  project_id: z.string().nullable(),
  text: z.string().nullable(),
  is_overdue: z.boolean(),
});

export const calendarEventsSchema = z.object({ items: z.array(calendarEventSchema) });

export const subscriptionSchema = z.object({
  active: z.boolean(),
  created_at: z.string().nullable(),
});

export const subscriptionTokenSchema = z.object({ token: z.string() });

export type EventKind = (typeof eventKinds)[number];
export type CalendarEvent = z.infer<typeof calendarEventSchema>;
export type CalendarSubscription = z.infer<typeof subscriptionSchema>;
