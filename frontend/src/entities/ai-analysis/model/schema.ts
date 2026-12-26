import { z } from "zod";

export const analysisKinds = [
  "extraction",
  "classification",
  "comparison",
  "summary",
  "financial_model",
  "completeness",
  "bank_statement",
] as const;
export const analysisStatuses = ["pending", "running", "succeeded", "failed"] as const;
export const indicatorNames = [
  "requested_amount",
  "total_project_cost",
  "sector",
  "new_jobs_count",
  "implementation_months",
  "investment_term_months",
  "projected_annual_revenue",
  "payback_months",
] as const;

const valueSchema = z.union([z.number(), z.string()]).nullable();

export const indicatorSchema = z.object({
  value: valueSchema,
  unit: z.string().nullable(),
  quote: z.string().nullable(),
  page: z.number().nullable(),
  confidence: z.number(),
  verified: z.boolean(),
});

export const extractionResultSchema = z.object({
  indicators: z.record(z.string(), indicatorSchema),
  conflicts: z.array(z.string()),
  chunk_count: z.number(),
});

export const classificationResultSchema = z.object({
  sector_code: z.string().nullable(),
  sector_confidence: z.number(),
  form_sector_code: z.string().nullable(),
  matches_form: z.boolean().nullable(),
  signals: z.array(
    z.object({
      category: z.string(),
      quote: z.string(),
      confidence: z.number(),
      verified: z.boolean(),
    }),
  ),
});

export const comparisonStatuses = [
  "match",
  "mismatch",
  "missing_in_document",
  "not_comparable",
] as const;

export const comparisonResultSchema = z.object({
  tolerance_percent: z.number(),
  explanations_available: z.boolean(),
  rows: z.array(
    z.object({
      field: z.string(),
      form_value: valueSchema,
      document_value: valueSchema,
      unit: z.string().nullable(),
      status: z.enum(comparisonStatuses),
      deviation_percent: z.number().nullable(),
      quote: z.string().nullable(),
      page: z.number().nullable(),
      verified: z.boolean(),
      explanation: z.string().nullable(),
    }),
  ),
});

export const summaryResultSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.object({ text: z.string(), severity: z.enum(["low", "medium", "high"]) })),
  questions: z.array(z.string()),
});

const flowIndicatorsSchema = z.object({
  irr_percent: z.number().nullable(),
  irr_reason: z
    .enum(["no_sign_change", "starts_with_income", "several_rates", "out_of_range"])
    .nullable(),
  payback_months: z.number().nullable(),
  total: z.number(),
});

export const financialModelResultSchema = z.object({
  truncated: z.boolean(),
  step: z.enum(["year", "quarter", "month"]).nullable(),
  periods: z.enum(["consecutive", "broken", "unknown"]),
  rows: z.array(
    z.object({
      name: z.enum(["revenue", "operating_costs", "capital_costs", "net_profit", "net_cash_flow"]),
      problem: z
        .enum([
          "not_found",
          "sheet_missing",
          "range_invalid",
          "outside_sheet",
          "not_numeric",
          "no_saved_value",
          "misaligned",
        ])
        .nullable(),
      sheet: z.string().nullable(),
      range: z.string().nullable(),
      multiplier: z.number().nullable(),
    }),
  ),
  flow_source: z.enum(["row", "calculated"]).nullable(),
  problem: z.enum(["rows_missing", "step_unknown", "periods_broken"]).nullable(),
  base: flowIndicatorsSchema.nullable(),
  scenarios: z.array(
    z.object({
      code: z.enum(["revenue_down", "costs_up", "late_launch"]),
      result: flowIndicatorsSchema.nullable(),
    }),
  ),
  minimum_irr_percent: z.number(),
  below_minimum: z.boolean().nullable(),
  form: z.array(
    z.object({
      field: z.enum(["projected_annual_revenue", "projected_annual_net_profit"]),
      form_value: z.number().nullable(),
      model_value: z.number().nullable(),
      status: z.enum(comparisonStatuses),
      deviation_percent: z.number().nullable(),
    }),
  ),
});

export const planSectionCodes = [
  "summary",
  "company_team",
  "product",
  "market",
  "competitors",
  "marketing",
  "technology",
  "cost",
  "staff",
  "investment_plan",
  "financial_plan",
  "risks",
] as const;

export const completenessResultSchema = z.object({
  sections: z.array(
    z.object({
      code: z.enum(planSectionCodes),
      status: z.enum(["present", "partial", "missing", "unverified"]),
      quote: z.string().nullable(),
      page: z.number().nullable(),
      lacks: z.string().nullable(),
    }),
  ),
  counts: z.object({
    present: z.number(),
    partial: z.number(),
    missing: z.number(),
    unverified: z.number(),
  }),
});

export const bankStatementResultSchema = z.object({
  problem: z.enum(["no_table", "columns_not_found", "period_too_long"]).nullable(),
  currency: z.string().nullable(),
  months: z.array(z.object({ month: z.string(), credit: z.number(), debit: z.number() })),
  credit: z.number(),
  debit: z.number(),
  closing: z.number().nullable(),
  reconciliation: z.enum(["match", "mismatch", "unknown"]),
  difference: z.number().nullable(),
  empty_months: z.number(),
  top_payer: z.object({ name: z.string(), share_percent: z.number() }).nullable(),
  other_tables: z.number(),
  form: z
    .object({
      form_value: z.number().nullable(),
      statement_value: z.number().nullable(),
      status: z.enum(["match", "mismatch", "missing_in_document", "not_comparable"]),
      deviation_percent: z.number().nullable(),
      reason: z.enum(["no_form_value", "currency", "short_period"]).nullable(),
    })
    .nullable(),
});

export const analysisSchema = z.object({
  kind: z.enum(analysisKinds),
  status: z.enum(analysisStatuses),
  result: z.record(z.string(), z.unknown()).nullable(),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  error_code: z.string().nullable(),
  updated_at: z.string(),
});

export const analysisListSchema = z.object({ items: z.array(analysisSchema) });

export const comparisonViewSchema = z.object({
  status: z.enum(["not_started", ...analysisStatuses]),
  rows: comparisonResultSchema.shape.rows,
  tolerance_percent: z.number().nullable(),
  explanations_available: z.boolean().nullable(),
  error_code: z.string().nullable(),
});
export const runStartedSchema = z.object({ job_ids: z.array(z.string()) });

export type AnalysisKind = (typeof analysisKinds)[number];
export type AnalysisStatus = (typeof analysisStatuses)[number];
export type Analysis = z.infer<typeof analysisSchema>;
export type Indicator = z.infer<typeof indicatorSchema>;
export type IndicatorValue = z.infer<typeof valueSchema>;
export type ExtractionResult = z.infer<typeof extractionResultSchema>;
export type ClassificationResult = z.infer<typeof classificationResultSchema>;
export type ComparisonResult = z.infer<typeof comparisonResultSchema>;
export type ComparisonRow = ComparisonResult["rows"][number];
export type SummaryResult = z.infer<typeof summaryResultSchema>;
export type FinancialModelResult = z.infer<typeof financialModelResultSchema>;
export type FlowIndicators = z.infer<typeof flowIndicatorsSchema>;
export type FormCheck = FinancialModelResult["form"][number];
export type CompletenessResult = z.infer<typeof completenessResultSchema>;
export type PlanSection = CompletenessResult["sections"][number];
export type BankStatementResult = z.infer<typeof bankStatementResultSchema>;
export type ComparisonView = z.infer<typeof comparisonViewSchema>;

export interface AnalysisSet {
  extraction?: Analysis;
  classification?: Analysis;
  comparison?: Analysis;
  summary?: Analysis;
  financial_model?: Analysis;
  completeness?: Analysis;
  bank_statement?: Analysis;
}

export function byKind(items: Analysis[]): AnalysisSet {
  const set: AnalysisSet = {};
  for (const item of items) {
    set[item.kind] = item;
  }
  return set;
}

export function isInProgress(analysis: Analysis | undefined): boolean {
  return analysis?.status === "pending" || analysis?.status === "running";
}

function parsed<T>(schema: z.ZodType<T>, analysis: Analysis | undefined): T | null {
  if (!analysis?.result) {
    return null;
  }
  const result = schema.safeParse(analysis.result);
  return result.success ? result.data : null;
}

export const resultOf = {
  extraction: (analysis: Analysis | undefined) => parsed(extractionResultSchema, analysis),
  classification: (analysis: Analysis | undefined) => parsed(classificationResultSchema, analysis),
  comparison: (analysis: Analysis | undefined) => parsed(comparisonResultSchema, analysis),
  summary: (analysis: Analysis | undefined) => parsed(summaryResultSchema, analysis),
  financial_model: (analysis: Analysis | undefined) => parsed(financialModelResultSchema, analysis),
  completeness: (analysis: Analysis | undefined) => parsed(completenessResultSchema, analysis),
  bank_statement: (analysis: Analysis | undefined) => parsed(bankStatementResultSchema, analysis),
};
