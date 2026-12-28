import { z } from "zod";

const usageSchema = z.object({ requests: z.number(), tokens: z.number() });

export const providerStatusSchema = z.object({
  provider: z.string(),
  model: z.string(),
  enabled: z.boolean(),
  has_key: z.boolean(),
  limits: z.object({
    requests_per_minute: z.number().nullable(),
    requests_per_day: z.number().nullable(),
    tokens_per_minute: z.number().nullable(),
    tokens_per_day: z.number().nullable(),
    usage_group: z.string().nullable(),
  }),
  usage: z.object({ minute: usageSchema, day: usageSchema }),
  cooldown_until: z.string().nullable(),
  last_error: z.string().nullable(),
});

export const providersOverviewSchema = z.object({
  mode: z.string(),
  items: z.array(providerStatusSchema),
});

export const llmCallSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  request_id: z.string().nullable(),
  application_id: z.string().nullable(),
  task: z.string(),
  provider: z.string(),
  model: z.string(),
  outcome: z.string(),
  attempt: z.number(),
  chain_position: z.number(),
  prompt_tokens: z.number().nullable(),
  completion_tokens: z.number().nullable(),
  duration_ms: z.number(),
  error_message: z.string().nullable(),
});

export const llmCallPageSchema = z.object({
  items: z.array(llmCallSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export const llmTasks = [
  "extraction",
  "classification",
  "comparison",
  "summary",
  "assistant",
  "model_rows",
  "plan_sections",
  "conclusion_draft",
  "meeting_notes",
  "project_question",
  "statement_columns",
] as const;
export const callOutcomes = [
  "success",
  "cache_hit",
  "rate_limited",
  "timeout",
  "provider_error",
  "invalid_output",
  "skipped_limit",
] as const;

export type ProviderStatus = z.infer<typeof providerStatusSchema>;
export type ProvidersOverview = z.infer<typeof providersOverviewSchema>;
export type LlmCall = z.infer<typeof llmCallSchema>;
export type LlmCallPage = z.infer<typeof llmCallPageSchema>;
