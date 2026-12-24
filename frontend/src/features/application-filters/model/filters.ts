import type { ApplicationQuery } from "@/entities/application";

export const ANALYST_PAGE_SIZE = 20;
export const filterStatuses = [
  "submitted",
  "prescreening",
  "in_review",
  "info_requested",
  "committee",
  "approved",
  "rejected",
  "withdrawn",
] as const;
export const ruleOveralls = ["eligible", "eligible_with_warnings", "not_eligible"] as const;
export const sortKeys = [
  "-created_at",
  "decision_due_at",
  "-decision_due_at",
  "-submitted_at",
  "-requested_amount",
  "requested_amount",
] as const;

export interface FilterValues {
  status: string;
  sector_id: string;
  region_id: string;
  rule_overall: string;
  q: string;
  sort: string;
  overdue: boolean;
  stage_overdue: boolean;
  mine: boolean;
  page: number;
}

interface ReadableParams {
  get(name: string): string | null;
}

export function readFilters(params: ReadableParams | null): FilterValues {
  const value = (name: string) => params?.get(name) ?? "";
  const page = Number(value("page"));
  return {
    status: value("status"),
    sector_id: value("sector_id"),
    region_id: value("region_id"),
    rule_overall: value("rule_overall"),
    q: value("q"),
    sort: value("sort"),
    overdue: value("overdue") === "1",
    stage_overdue: value("stage_overdue") === "1",
    mine: value("mine") === "1",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeFilters(values: FilterValues): string {
  const params = new URLSearchParams();
  for (const name of ["status", "sector_id", "region_id", "rule_overall", "q", "sort"] as const) {
    if (values[name]) {
      params.set(name, values[name]);
    }
  }
  if (values.overdue) {
    params.set("overdue", "1");
  }
  if (values.stage_overdue) {
    params.set("stage_overdue", "1");
  }
  if (values.mine) {
    params.set("mine", "1");
  }
  if (values.page > 1) {
    params.set("page", String(values.page));
  }
  return params.toString();
}

export function toApplicationQuery(values: FilterValues, userId: string | null): ApplicationQuery {
  const query: ApplicationQuery = { page: values.page, page_size: ANALYST_PAGE_SIZE };
  for (const name of ["status", "sector_id", "region_id", "rule_overall", "sort"] as const) {
    if (values[name]) {
      query[name] = values[name];
    }
  }
  if (values.q.trim()) {
    query.q = values.q.trim();
  }
  if (values.overdue) {
    query.overdue = true;
  }
  if (values.stage_overdue) {
    query.stage_overdue = true;
  }
  if (values.mine && userId) {
    query.assigned_analyst_id = userId;
  }
  return query;
}

export function hasFilters(values: FilterValues): boolean {
  return writeFilters({ ...values, page: 1, sort: "" }) !== "";
}

export const emptyFilters: FilterValues = {
  status: "",
  sector_id: "",
  region_id: "",
  rule_overall: "",
  q: "",
  sort: "",
  overdue: false,
  stage_overdue: false,
  mine: false,
  page: 1,
};
