import type { ApplicationQuery } from "@/entities/application";

export const STAFF_PAGE_SIZE = 20;

export const textConditions = [
  "status",
  "stage",
  "region_id",
  "sector_id",
  "assigned_analyst_id",
  "rejection_reason",
  "submitted_from",
  "submitted_to",
  "decided_from",
  "decided_to",
] as const;
export const flagConditions = ["stage_overdue", "in_work", "unassigned"] as const;

export type TextCondition = (typeof textConditions)[number];
export type FlagCondition = (typeof flagConditions)[number];
export type Conditions = Partial<Record<TextCondition | FlagCondition, string>>;

interface ReadableParams {
  get(name: string): string | null;
}

export function readConditions(params: ReadableParams | null): Conditions {
  const found: Conditions = {};
  for (const name of [...textConditions, ...flagConditions]) {
    const value = params?.get(name);
    if (value) {
      found[name] = value;
    }
  }
  return found;
}

export function readPage(params: ReadableParams | null): number {
  const page = Number(params?.get("page"));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

export function writeConditions(conditions: Conditions, page = 1): string {
  const params = new URLSearchParams({ ...conditions });
  if (page > 1) {
    params.set("page", String(page));
  }
  return params.toString();
}

export function without(conditions: Conditions, names: readonly string[]): Conditions {
  return Object.fromEntries(Object.entries(conditions).filter(([name]) => !names.includes(name)));
}

export function toStaffQuery(conditions: Conditions, page: number): ApplicationQuery {
  const query: ApplicationQuery = { page, page_size: STAFF_PAGE_SIZE, sort: "-submitted_at" };
  for (const name of textConditions) {
    const value = conditions[name];
    if (value) {
      query[name] = value;
    }
  }
  for (const name of flagConditions) {
    if (conditions[name] === "1") {
      query[name] = true;
    }
  }
  return query;
}
