import { z } from "zod";

const applicationStatuses = [
  "draft",
  "submitted",
  "prescreening",
  "in_review",
  "info_requested",
  "committee",
  "approved",
  "rejected",
  "withdrawn",
] as const;

export const meetingItemSchema = z.object({
  application_id: z.string(),
  number: z.string().nullable(),
  title: z.string().nullable(),
  organization_name: z.string().nullable(),
  requested_amount: z.number().nullable(),
  status: z.enum(applicationStatuses),
  speaker_id: z.string().nullable(),
  speaker_name: z.string().nullable(),
  result: z.enum(["approved", "rejected", "returned", "no_quorum", "withdrawn"]).nullable(),
  votes: z
    .object({
      in_favour: z.number(),
      against: z.number(),
      abstained: z.number(),
      recused: z.number(),
      silent: z.number(),
    })
    .nullable(),
});

export const meetingSchema = z.object({
  id: z.string(),
  number: z.number(),
  held_at: z.string(),
  place: z.string(),
  status: z.enum(["planned", "held", "cancelled"]),
  can_hold: z.boolean(),
  items: z.array(meetingItemSchema),
});

export const meetingListSchema = z.object({ items: z.array(meetingSchema) });

export const candidatesSchema = z.object({
  applications: z.array(
    z.object({
      id: z.string(),
      number: z.string().nullable(),
      title: z.string().nullable(),
      organization_name: z.string().nullable(),
      requested_amount: z.number().nullable(),
      analyst_id: z.string().nullable(),
    }),
  ),
  speakers: z.array(z.object({ id: z.string(), full_name: z.string() })),
});

export type Meeting = z.infer<typeof meetingSchema>;
export type MeetingItem = z.infer<typeof meetingItemSchema>;
export type MeetingCandidates = z.infer<typeof candidatesSchema>;

export interface MeetingWrite {
  held_at: string;
  place: string;
  items: { application_id: string; speaker_id: string | null }[];
}
