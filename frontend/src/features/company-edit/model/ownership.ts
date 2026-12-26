import type { AccountCurrency, Ownership } from "@/entities/organization";

export interface FounderRow {
  key: number;
  name: string;
  share: string;
  beneficiary: boolean;
}

export interface ManagerRow {
  key: number;
  name: string;
  position: string;
}

export interface AccountRow {
  key: number;
  bank: string;
  currency: AccountCurrency;
  digits: string;
}

export interface OwnershipRows {
  founders: FounderRow[];
  managers: ManagerRow[];
  accounts: AccountRow[];
}

export type OwnershipProblem = "name" | "share" | "bank" | "digits";

const NAME_MIN = 2;
const WHOLE = 100;

export function toOwnershipRows(source: Ownership): OwnershipRows {
  return {
    founders: source.founders.map((item, key) => ({
      key,
      name: item.full_name,
      share: String(item.share_percent),
      beneficiary: item.is_beneficiary,
    })),
    managers: source.managers.map((item, key) => ({
      key,
      name: item.full_name,
      position: item.position ?? "",
    })),
    accounts: source.accounts.map((item, key) => ({
      key,
      bank: item.bank,
      currency: item.currency,
      digits: item.last_digits,
    })),
  };
}

export function parseShare(value: string): number | null {
  const text = value.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) {
    return null;
  }
  const share = Number(text);
  return share > 0 && share <= WHOLE ? share : null;
}

export function shareDifference(founders: readonly FounderRow[]): number {
  const total = founders.reduce(
    (sum, item) => sum + Math.round((parseShare(item.share) ?? 0) * 100),
    0,
  );
  return (total - WHOLE * 100) / 100;
}

export function ownershipProblems(rows: OwnershipRows): Record<string, OwnershipProblem> {
  const problems: Record<string, OwnershipProblem> = {};
  for (const item of rows.founders) {
    if (item.name.trim().length < NAME_MIN) {
      problems[`founder-name-${String(item.key)}`] = "name";
    }
    if (parseShare(item.share) === null) {
      problems[`founder-share-${String(item.key)}`] = "share";
    }
  }
  for (const item of rows.managers) {
    if (item.name.trim().length < NAME_MIN) {
      problems[`manager-name-${String(item.key)}`] = "name";
    }
  }
  for (const item of rows.accounts) {
    if (item.bank.trim().length < NAME_MIN) {
      problems[`account-bank-${String(item.key)}`] = "bank";
    }
    if (!/^\d{4}$/.test(item.digits)) {
      problems[`account-digits-${String(item.key)}`] = "digits";
    }
  }
  return problems;
}

export function toOwnership(rows: OwnershipRows): Ownership {
  return {
    founders: rows.founders.map((item) => ({
      full_name: item.name.trim(),
      share_percent: parseShare(item.share) ?? 0,
      is_beneficiary: item.beneficiary,
    })),
    managers: rows.managers.map((item) => ({
      full_name: item.name.trim(),
      position: item.position.trim() || null,
    })),
    accounts: rows.accounts.map((item) => ({
      bank: item.bank.trim(),
      currency: item.currency,
      last_digits: item.digits,
    })),
  };
}

export function nextKey(rows: readonly { key: number }[]): number {
  return rows.reduce((highest, row) => Math.max(highest, row.key), -1) + 1;
}

export function sameOwnership(first: OwnershipRows, second: OwnershipRows): boolean {
  return JSON.stringify(toOwnership(first)) === JSON.stringify(toOwnership(second));
}
