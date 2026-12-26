import { z } from "zod";

export const expertises = ["legal", "risk", "valuation"] as const;
export const verdicts = ["positive", "with_remarks", "negative"] as const;

export const opinionSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  application_number: z.string().nullable(),
  application_title: z.string().nullable(),
  expertise: z.enum(expertises),
  assigned_to_id: z.string(),
  assigned_to_name: z.string().nullable(),
  requested_by_name: z.string().nullable(),
  question: z.string().nullable(),
  due_on: z.string(),
  is_overdue: z.boolean(),
  status: z.enum(["requested", "submitted"]),
  verdict: z.enum(verdicts).nullable(),
  body: z.string().nullable(),
  created_at: z.string(),
  submitted_at: z.string().nullable(),
  can_submit: z.boolean(),
});

export const opinionListSchema = z.object({ items: z.array(opinionSchema) });

export const applicationOpinionsSchema = opinionListSchema.extend({
  required: z.array(z.enum(expertises)),
  ready: z.boolean(),
});

export const expertListSchema = z.object({
  items: z.array(
    z.object({ id: z.string(), full_name: z.string(), expertise: z.enum(expertises) }),
  ),
});

export type Expertise = (typeof expertises)[number];
export type OpinionVerdict = (typeof verdicts)[number];
export type ExpertOpinion = z.infer<typeof opinionSchema>;
export type ApplicationOpinions = z.infer<typeof applicationOpinionsSchema>;
export type Expert = z.infer<typeof expertListSchema>["items"][number];

export interface OpinionRequest {
  expertise: Expertise;
  assigned_to_id: string;
  due_on: string;
  question: string | null;
}

export function isExpertise(value: string): value is Expertise {
  return expertises.some((item) => item === value);
}
