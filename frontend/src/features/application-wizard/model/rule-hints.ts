import { numberParameter, type FundConditions } from "@/entities/fund-profile";
import { sharePercent } from "./finance-schema";

export type RuleHintCode = "type" | "share" | "term" | "amount" | "own";

export interface RuleHint {
  code: RuleHintCode;
  passed: boolean;
  actual: number | null;
  min: number | null;
  max: number | null;
  side: "min" | "max" | null;
  gap: number;
}

export interface HintInput {
  financing_type: string;
  requested_amount: number;
  own_contribution: number;
  total_project_cost: number;
  investment_term_months: number;
}

function bounded(
  code: RuleHintCode,
  actual: number,
  min: number | null,
  max: number | null,
): RuleHint {
  let side: RuleHint["side"] = null;
  let gap = 0;
  if (min !== null && actual < min) {
    side = "min";
    gap = min - actual;
  } else if (max !== null && actual > max) {
    side = "max";
    gap = actual - max;
  }
  return { code, passed: side === null, actual, min, max, side, gap };
}

export function ruleHints(input: HintInput, parameters: FundConditions["parameters"]): RuleHint[] {
  const hints: RuleHint[] = [];
  const allowed = parameters.allowed_financing_types;
  if (Array.isArray(allowed)) {
    hints.push({
      code: "type",
      passed: allowed.includes(input.financing_type),
      actual: null,
      min: null,
      max: null,
      side: null,
      gap: 0,
    });
  }
  const total = input.total_project_cost;
  const requested = input.requested_amount;
  if (Number.isFinite(requested)) {
    const minimum = numberParameter(parameters, "min_investment_amount");
    const maximum = numberParameter(parameters, "max_investment_amount");
    if (minimum !== null || maximum !== null) {
      hints.push(bounded("amount", requested, minimum, maximum));
    }
  }
  const maxShare = numberParameter(parameters, "max_fund_share_percent");
  const share = sharePercent(requested, total);
  if (maxShare !== null && share !== null) {
    const over = Math.ceil(requested - (total * maxShare) / 100);
    hints.push({
      code: "share",
      passed: over <= 0,
      actual: share,
      min: null,
      max: maxShare,
      side: over > 0 ? "max" : null,
      gap: Math.max(over, 0),
    });
  }
  const minOwn = numberParameter(parameters, "min_own_contribution_percent");
  const ownShare = sharePercent(input.own_contribution, total);
  if (minOwn !== null && ownShare !== null) {
    const short = Math.ceil((total * minOwn) / 100 - input.own_contribution);
    hints.push({
      code: "own",
      passed: short <= 0,
      actual: ownShare,
      min: minOwn,
      max: null,
      side: short > 0 ? "min" : null,
      gap: Math.max(short, 0),
    });
  }
  const maxTerm = numberParameter(parameters, "max_investment_term_months");
  if (maxTerm !== null && Number.isFinite(input.investment_term_months)) {
    hints.push(bounded("term", input.investment_term_months, null, maxTerm));
  }
  return hints;
}
