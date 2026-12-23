import { z } from "zod";

const stageCountSchema = z.object({ code: z.string(), title: z.string(), count: z.number() });

const groupSchema = z.object({
  id: z.string().nullable(),
  title: z.string().nullable(),
  count: z.number(),
  requested_amount: z.number(),
});

export const overviewSchema = z.object({
  date_from: z.string(),
  date_to: z.string(),
  submitted: z.number(),
  approved_of_submitted: z.number(),
  requested_amount: z.number(),
  overdue: z.array(stageCountSchema),
  funnel: z.array(stageCountSchema),
  durations: z.array(
    z.object({
      code: z.string(),
      title: z.string(),
      norm_days: z.number().nullable(),
      average_days: z.number().nullable(),
      finished: z.number(),
    }),
  ),
  decisions: z.object({ approved: z.number(), rejected: z.number() }),
  rejection_reasons: z.array(z.object({ code: z.string(), title: z.string(), votes: z.number() })),
  regions: z.array(groupSchema),
  sectors: z.array(groupSchema),
  workload: z.array(
    z.object({
      analyst_id: z.string().nullable(),
      name: z.string().nullable(),
      in_work: z.number(),
      overdue: z.number(),
    }),
  ),
});

export type Overview = z.infer<typeof overviewSchema>;
export type OverviewGroup = Overview["regions"][number];
