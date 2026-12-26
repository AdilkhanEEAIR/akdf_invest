import { z } from "zod";

export const trancheSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  position: z.number(),
  amount: z.number(),
  purpose: z.string(),
  planned_on: z.string(),
  status: z.enum(["planned", "requested", "approved", "paid", "rejected"]),
  note: z.string().nullable(),
  decided_by: z.string().nullable(),
  paid_on: z.string().nullable(),
  conditions: z.array(z.object({ id: z.string(), title: z.string(), closed: z.boolean() })),
  blockers: z.array(z.string()),
});

export const trancheListSchema = z.object({
  items: z.array(trancheSchema),
  approved_amount: z.number(),
  planned_amount: z.number(),
  released_amount: z.number(),
});

export type Tranche = z.infer<typeof trancheSchema>;
export type TrancheStatus = Tranche["status"];
