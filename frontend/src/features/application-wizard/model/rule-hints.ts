import { numberParameter, type FundConditions } from "@/entities/fund-profile";
import { sharePercent } from "./finance-schema";

export type RuleHintCode = "R-002" | "R-003" | "R-004" | "R-007" | "R-008" | "R-009";

export interface RuleHint {
  code: RuleHintCode;
  passed: boolean;
  actual: number | string;
  limit: number | string;
}

export interface HintInput {
  financing_type: string;
  requested_amount: number;
  own_contribution: number;
  total_project_cost: number;
  investment_term_months: number;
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
  const share = sharePercent(input.requested_amount, input.total_project_cost);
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
  if (Number.isFinite(input.requested_amount)) {
    const minimum = numberParameter(parameters, "min_investment_amount");
    const maximum = numberParameter(parameters, "max_investment_amount");
    if (minimum !== null) {
      hints.push({
        code: "R-007",
        passed: input.requested_amount >= minimum,
        actual: input.requested_amount,
        limit: minimum,
      });
    }
    if (maximum !== null) {
      hints.push({
        code: "R-008",
        passed: input.requested_amount <= maximum,
        actual: input.requested_amount,
        limit: maximum,
      });
    }
  }
  const minOwn = numberParameter(parameters, "min_own_contribution_percent");
  const ownShare = sharePercent(input.own_contribution, input.total_project_cost);
  if (minOwn !== null && ownShare !== null) {
    hints.push({
      code: "R-009",
      passed: input.own_contribution * 100 >= input.total_project_cost * minOwn,
      actual: ownShare,
      limit: minOwn,
    });
  }
  return hints;
}
