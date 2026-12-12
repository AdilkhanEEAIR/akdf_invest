import type { FundConditions } from "@/entities/fund-profile";
import { fundSharePercent } from "./finance-schema";

export type RuleHintCode = "R-002" | "R-003" | "R-004";

export interface RuleHint {
  code: RuleHintCode;
  passed: boolean;
  actual: number | string;
  limit: number | string;
}

export interface HintInput {
  financing_type: string;
  requested_amount: number;
  total_project_cost: number;
  investment_term_months: number;
}

function numberParameter(parameters: FundConditions["parameters"], name: string): number | null {
  const value = parameters[name];
  return typeof value === "number" ? value : null;
}

export function ruleHints(input: HintInput, parameters: FundConditions["parameters"]): RuleHint[] {
  const hints: RuleHint[] = [];
  const allowed = parameters.allowed_financing_types;
  if (Array.isArray(allowed)) {
    hints.push({
      code: "R-002",
      passed: allowed.includes(input.financing_type),
      actual: input.financing_type,
      limit: allowed.join(", "),
    });
  }
  const maxShare = numberParameter(parameters, "max_fund_share_percent");
  const share = fundSharePercent(input.requested_amount, input.total_project_cost);
  if (maxShare !== null && share !== null) {
    hints.push({ code: "R-003", passed: share <= maxShare, actual: share, limit: maxShare });
  }
  const maxTerm = numberParameter(parameters, "max_investment_term_months");
  if (maxTerm !== null && Number.isFinite(input.investment_term_months)) {
    hints.push({
      code: "R-004",
      passed: input.investment_term_months <= maxTerm,
      actual: input.investment_term_months,
      limit: maxTerm,
    });
  }
  return hints;
}
