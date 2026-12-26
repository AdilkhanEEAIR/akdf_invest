import type { ProfileConfig, RulesText } from "@/entities/fund-profile";

export const numberFields = [
  "decision_deadline_months",
  "deadline_warning_days",
  "comparison_tolerance_percent",
  "portfolio_signal_threshold_percent",
] as const;

export const parameterFields = [
  "max_fund_share_percent",
  "max_investment_term_months",
  "min_own_contribution_percent",
  "min_investment_amount",
  "max_investment_amount",
] as const;

export type ValueField = (typeof numberFields)[number] | (typeof parameterFields)[number];

export interface ProfileState {
  name: string;
  config: ProfileConfig;
  rules_text: RulesText;
}

export type ProfileChange =
  | { kind: "name"; from: string; to: string }
  | { kind: "value"; field: ValueField; from: number | null; to: number | null }
  | { kind: "sectors"; added: string[]; removed: string[] }
  | { kind: "rule"; code: string; enabled: boolean }
  | { kind: "texts"; count: number }
  | { kind: "route"; stages: number }
  | { kind: "expertise"; now: string[] }
  | { kind: "access"; now: string[] }
  | { kind: "holidays"; added: string[]; removed: string[] }
  | { kind: "voting"; from: number | null; to: number | null };

function parameter(config: ProfileConfig, field: string): number | null {
  const value = config.parameters[field];
  return typeof value === "number" ? value : null;
}

function codes(config: ProfileConfig): string[] {
  const value = config.parameters.priority_sector_codes;
  return Array.isArray(value) ? value : [];
}

export function profileChanges(before: ProfileState, after: ProfileState): ProfileChange[] {
  const changes: ProfileChange[] = [];
  if (before.name !== after.name) {
    changes.push({ kind: "name", from: before.name, to: after.name });
  }
  for (const field of parameterFields) {
    const from = parameter(before.config, field);
    const to = parameter(after.config, field);
    if (from !== to) {
      changes.push({ kind: "value", field, from, to });
    }
  }
  for (const field of numberFields) {
    if (before.config[field] !== after.config[field]) {
      changes.push({ kind: "value", field, from: before.config[field], to: after.config[field] });
    }
  }
  const was = new Set(codes(before.config));
  const now = new Set(codes(after.config));
  const added = [...now].filter((code) => !was.has(code));
  const removed = [...was].filter((code) => !now.has(code));
  if (added.length > 0 || removed.length > 0) {
    changes.push({ kind: "sectors", added, removed });
  }
  for (const rule of after.config.rules) {
    const previous = before.config.rules.find((item) => item.code === rule.code);
    if (previous && previous.enabled !== rule.enabled) {
      changes.push({ kind: "rule", code: rule.code, enabled: rule.enabled });
    }
  }
  const count = (["ru", "ky", "en"] as const).reduce(
    (total, language) =>
      total +
      after.rules_text[language].filter((item) => {
        const old = before.rules_text[language].find((entry) => entry.id === item.id);
        return old?.title !== item.title || old.body !== item.body;
      }).length,
    0,
  );
  if (count > 0) {
    changes.push({ kind: "texts", count });
  }
  const route = after.config.review_route ?? [];
  if (JSON.stringify(before.config.review_route ?? []) !== JSON.stringify(route)) {
    changes.push({ kind: "route", stages: route.length });
  }
  const required = after.config.required_expertise ?? [];
  if ([...(before.config.required_expertise ?? [])].sort().join() !== [...required].sort().join()) {
    changes.push({ kind: "expertise", now: required });
  }
  const roles = after.config.second_step_roles ?? [];
  if ([...(before.config.second_step_roles ?? [])].sort().join() !== [...roles].sort().join()) {
    changes.push({ kind: "access", now: roles });
  }
  const daysBefore = new Set(before.config.holidays ?? []);
  const daysAfter = new Set(after.config.holidays ?? []);
  const addedDays = [...daysAfter].filter((day) => !daysBefore.has(day));
  const removedDays = [...daysBefore].filter((day) => !daysAfter.has(day));
  if (addedDays.length > 0 || removedDays.length > 0) {
    changes.push({ kind: "holidays", added: addedDays, removed: removedDays });
  }
  const quorumBefore = before.config.voting?.quorum ?? null;
  const quorumAfter = after.config.voting?.quorum ?? null;
  if (quorumBefore !== quorumAfter) {
    changes.push({ kind: "voting", from: quorumBefore, to: quorumAfter });
  }
  return changes;
}
