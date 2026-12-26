import { z } from "zod";

export const metricKinds = ["revenue", "net_profit", "jobs"] as const;

export const signalSchema = z.object({
  metric: z.enum(metricKinds),
  period: z.string(),
  plan_value: z.number(),
  fact_value: z.number(),
  deviation_percent: z.number(),
});

export const projectSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  application_number: z.string().nullable(),
  title: z.string(),
  organization_name: z.string().nullable(),
  sector_id: z.string(),
  region_id: z.string(),
  status: z.enum(["active", "exited"]),
  invested_amount: z.number(),
  fund_share_percent: z.number(),
  planned_jobs: z.number(),
  investment_date: z.string(),
  planned_exit_date: z.string(),
  exited_at: z.string().nullable(),
  exit_note: z.string().nullable(),
  signals: z.array(signalSchema),
  overdue_obligations: z.number(),
  breached_obligations: z.number(),
  released_amount: z.number(),
  overdue_reports: z.number(),
});

export const metricSchema = z.object({
  period: z.string(),
  metric: z.enum(metricKinds),
  plan_value: z.number().nullable(),
  fact_value: z.number().nullable(),
  updated_at: z.string(),
});

export const projectDetailSchema = projectSchema.extend({
  metrics: z.array(metricSchema),
  signal_threshold_percent: z.number(),
});

export const projectPageSchema = z.object({
  items: z.array(projectSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

const breakdownSchema = z.object({
  id: z.string(),
  projects: z.number(),
  invested_amount: z.number(),
});

export const summarySchema = z.object({
  projects_total: z.number(),
  active: z.number(),
  exited: z.number(),
  invested_amount: z.number(),
  released_amount: z.number(),
  planned_jobs: z.number(),
  fact_jobs: z.number(),
  by_sector: z.array(breakdownSchema),
  by_region: z.array(breakdownSchema),
  with_signals: z.array(z.object({ id: z.string(), title: z.string(), signals: z.number() })),
});

export const publicPortfolioSchema = z.object({
  projects_total: z.number(),
  invested_amount: z.number(),
  planned_jobs: z.number(),
  by_sector: z.array(z.object({ id: z.string(), projects: z.number() })),
  by_region: z.array(z.object({ id: z.string(), projects: z.number() })),
});

export const ownProjectListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      application_id: z.string(),
      title: z.string(),
      status: z.enum(["active", "exited"]),
      invested_amount: z.number(),
      fund_share_percent: z.number(),
      investment_date: z.string(),
      planned_exit_date: z.string(),
      open_obligations: z.number(),
      overdue_obligations: z.number(),
      waiting_reports: z.number(),
      overdue_reports: z.number(),
    }),
  ),
});

export type MetricKind = (typeof metricKinds)[number];
export type PortfolioSignal = z.infer<typeof signalSchema>;
export type PortfolioProject = z.infer<typeof projectSchema>;
export type ProjectDetail = z.infer<typeof projectDetailSchema>;
export type ProjectMetric = z.infer<typeof metricSchema>;
export type PortfolioSummary = z.infer<typeof summarySchema>;
export type PublicPortfolio = z.infer<typeof publicPortfolioSchema>;
export type Breakdown = PortfolioSummary["by_sector"][number];
