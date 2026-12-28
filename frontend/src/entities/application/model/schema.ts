import { z } from "zod";

export const applicationStatuses = [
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
export const wizardSteps = ["company", "project", "finance", "documents", "review"] as const;
export const financingTypes = ["equity", "loan", "grant"] as const;
export const exitStrategies = [
  "founders_buyback",
  "strategic_sale",
  "third_party_sale",
  "other",
] as const;
export const prohibitedFlagNames = [
  "defense_dual_use",
  "gambling",
  "forced_or_child_labor",
  "political_parties",
] as const;

export const applicationStatusSchema = z.enum(applicationStatuses);
export const wizardStepSchema = z.enum(wizardSteps);

export const currentStageSchema = z.object({
  code: z.string().nullable(),
  name: z.string(),
  position: z.number(),
  total: z.number(),
  started_at: z.string().nullable().default(null),
  due_at: z.string().nullable(),
  is_overdue: z.boolean().nullable(),
  is_paused: z.boolean().nullable(),
});

export const stageStatuses = ["in_review", "committee"] as const;
export const stageOutcomes = ["passed", "returned", "closed"] as const;

export const stagesSchema = z.object({
  route: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      status: z.enum(stageStatuses),
      working_days: z.number(),
    }),
  ),
  items: z.array(
    z.object({
      position: z.number(),
      code: z.string(),
      name: z.string(),
      started_at: z.string(),
      due_at: z.string(),
      finished_at: z.string().nullable(),
      paused_at: z.string().nullable(),
      paused_working_days: z.number(),
      outcome: z.enum(stageOutcomes).nullable(),
      note: z.string().nullable(),
      is_overdue: z.boolean(),
    }),
  ),
  current: currentStageSchema.nullable(),
});

export const applicationSchema = z.object({
  id: z.string(),
  number: z.string().nullable(),
  status: applicationStatusSchema,
  source: z.enum(["online", "walk_in"]).optional(),
  current_step: wizardStepSchema,
  version: z.number(),
  organization_id: z.string(),
  assigned_analyst_id: z.string().nullable().optional(),
  company_snapshot: z.record(z.string(), z.unknown()).nullable().optional(),
  title: z.string().nullable(),
  sector_id: z.string().nullable(),
  project_region_id: z.string().nullable(),
  description: z.string().nullable(),
  goals: z.string().nullable(),
  new_jobs_count: z.number().nullable(),
  planned_start_date: z.string().nullable(),
  implementation_months: z.number().nullable(),
  prohibited_flags: z.record(z.string(), z.boolean()).nullable(),
  financing_type: z.enum(financingTypes).nullable(),
  total_project_cost: z.number().nullable(),
  requested_amount: z.number().nullable(),
  own_contribution: z.number().nullable(),
  other_financing: z.number(),
  investment_term_months: z.number().nullable(),
  current_annual_revenue: z.number().nullable(),
  projected_annual_revenue: z.number().nullable(),
  projected_annual_net_profit: z.number().nullable(),
  payback_months: z.number().nullable(),
  exit_strategy: z.enum(exitStrategies).nullable(),
  exit_strategy_note: z.string().nullable(),
  submitted_at: z.string().nullable(),
  decision_due_at: z.string().nullable(),
  withdrawal_reason: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  current_stage: currentStageSchema.nullable().optional(),
});

export const applicationListItemSchema = z.object({
  id: z.string(),
  number: z.string().nullable(),
  title: z.string().nullable(),
  status: applicationStatusSchema,
  source: z.enum(["online", "walk_in"]).optional(),
  organization_name: z.string().nullable(),
  sector_id: z.string().nullable(),
  requested_amount: z.number().nullable(),
  assigned_analyst_id: z.string().nullable(),
  assigned_analyst_name: z.string().nullable(),
  rule_overall: z.enum(["eligible", "eligible_with_warnings", "not_eligible"]).nullable(),
  submitted_at: z.string().nullable(),
  decision_due_at: z.string().nullable(),
  created_at: z.string(),
  current_stage: currentStageSchema.nullable().optional(),
  voting: z
    .object({
      voted: z.number(),
      members: z.number(),
      can_vote: z.boolean(),
      my_vote: z.enum(["for", "against", "abstain", "recused"]).nullable(),
    })
    .nullable()
    .optional(),
});

export const boardQueueSchema = z.object({
  waiting: z.array(applicationListItemSchema),
  voted: z.array(applicationListItemSchema),
  decided: z.array(applicationListItemSchema),
});

export type BoardQueue = z.infer<typeof boardQueueSchema>;

export const taskSchema = z.object({
  application_id: z.string(),
  number: z.string().nullable(),
  title: z.string().nullable(),
  organization_name: z.string().nullable(),
  sector_id: z.string().nullable().default(null),
  stage_name: z.string(),
  stage_started_at: z.string().nullable().default(null),
  due_at: z.string(),
  group: z.enum(["overdue", "today", "week", "later"]),
  instead_of: z.string().nullable().default(null),
  reasons: z.array(
    z.object({
      kind: z.enum(["rework", "answer", "documents", "stage", "contact", "unassigned"]),
      count: z.number(),
      text: z.string().nullable(),
    }),
  ),
});

export const taskListSchema = z.object({
  items: z.array(taskSchema),
  total: z.number(),
  urgent: z.number(),
});

export type Task = z.infer<typeof taskSchema>;
export type TaskList = z.infer<typeof taskListSchema>;

const relatedItemSchema = z.object({
  id: z.string(),
  number: z.string().nullable(),
  title: z.string().nullable(),
  status: applicationStatusSchema,
  organization_name: z.string().nullable(),
  requested_amount: z.number().nullable(),
  approved_amount: z.number().nullable(),
  submitted_at: z.string().nullable(),
  decided_at: z.string().nullable(),
  refusal_reasons: z.array(z.string()),
  same_region: z.boolean(),
  amount_difference_percent: z.number().nullable(),
});

export const relatedSchema = z.object({
  same_company: z.array(relatedItemSchema),
  similar: z.array(relatedItemSchema),
});

export type RelatedItem = z.infer<typeof relatedItemSchema>;
export type Related = z.infer<typeof relatedSchema>;

export const pipelineSchema = z.object({
  columns: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      status: applicationStatusSchema,
      stage_code: z.string().nullable(),
      total: z.number(),
      items: z.array(applicationListItemSchema),
    }),
  ),
});

export const applicationPageSchema = z.object({
  items: z.array(applicationListItemSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export const statusHistoryEntrySchema = z.object({
  transition_code: z.string(),
  from_status: applicationStatusSchema.nullable(),
  to_status: applicationStatusSchema,
  actor_role: z.string(),
  comment: z.string().nullable(),
  created_at: z.string(),
});

export const statusHistorySchema = z.object({ items: z.array(statusHistoryEntrySchema) });

export const openStatuses: readonly ApplicationStatusValue[] = [
  "draft",
  "submitted",
  "prescreening",
  "in_review",
  "info_requested",
  "committee",
];

type ApplicationStatusValue = (typeof applicationStatuses)[number];

export type Application = z.infer<typeof applicationSchema>;
export type StatusHistoryEntry = z.infer<typeof statusHistoryEntrySchema>;
export type ApplicationListItem = z.infer<typeof applicationListItemSchema>;
export type ApplicationPage = z.infer<typeof applicationPageSchema>;
export type Pipeline = z.infer<typeof pipelineSchema>;
export type CurrentStage = z.infer<typeof currentStageSchema>;
export type Stages = z.infer<typeof stagesSchema>;
export type StageRecord = Stages["items"][number];
export type RouteStage = Stages["route"][number];
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;
export type WizardStep = z.infer<typeof wizardStepSchema>;
export type FinancingType = (typeof financingTypes)[number];
export type ExitStrategy = (typeof exitStrategies)[number];
export type ProhibitedFlagName = (typeof prohibitedFlagNames)[number];

export type EditableField =
  | "title"
  | "sector_id"
  | "project_region_id"
  | "description"
  | "goals"
  | "new_jobs_count"
  | "planned_start_date"
  | "implementation_months"
  | "financing_type"
  | "total_project_cost"
  | "requested_amount"
  | "own_contribution"
  | "other_financing"
  | "investment_term_months"
  | "current_annual_revenue"
  | "projected_annual_revenue"
  | "projected_annual_net_profit"
  | "payback_months"
  | "exit_strategy"
  | "exit_strategy_note";

export type ApplicationUpdatePayload = { version: number; current_step?: WizardStep } & Partial<
  Pick<Application, EditableField>
> & { prohibited_flags?: Record<ProhibitedFlagName, boolean> };

export const inviteLinkSchema = z.object({ invite_url: z.string(), expires_at: z.string() });
export type InviteLink = z.infer<typeof inviteLinkSchema>;
