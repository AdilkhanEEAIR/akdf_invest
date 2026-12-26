import { z } from "zod";

export const contactKinds = ["call", "meeting", "visit", "email"] as const;

export const contactSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  kind: z.enum(contactKinds),
  happened_at: z.string(),
  participants: z.string(),
  summary: z.string(),
  next_step: z.string().nullable(),
  next_step_due: z.string().nullable(),
  step_done_at: z.string().nullable(),
  step_done_by_name: z.string().nullable(),
  author_id: z.string(),
  author_name: z.string().nullable(),
  created_at: z.string(),
  is_edited: z.boolean(),
  can_edit: z.boolean(),
});

export const contactListSchema = z.object({ items: z.array(contactSchema) });

const noteDecisionSchema = z.object({
  text: z.string(),
  quote: z.string(),
  verified: z.boolean(),
});

const noteTaskSchema = noteDecisionSchema.extend({
  owner: z.string().nullable(),
  due_on: z.string().nullable(),
  due_quote: z.string().nullable(),
});

export const meetingNotesSchema = z.object({
  summary: z.string(),
  participants: z.array(z.string()),
  decisions: z.array(noteDecisionSchema),
  tasks: z.array(noteTaskSchema),
});

export type MeetingNotes = z.infer<typeof meetingNotesSchema>;
export type NoteTask = z.infer<typeof noteTaskSchema>;
export type ContactKind = (typeof contactKinds)[number];
export type Contact = z.infer<typeof contactSchema>;

export interface ContactInput {
  kind: ContactKind;
  happened_at: string;
  participants: string;
  summary: string;
  next_step: string | null;
  next_step_due: string | null;
}

export function hasOpenStep(contact: Contact): boolean {
  return contact.next_step !== null && contact.step_done_at === null;
}
