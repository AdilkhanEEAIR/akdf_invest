import { useSyncExternalStore } from "react";

function subscribe() {
  return () => undefined;
}

function localDay() {
  const now = new Date();
  return now.getFullYear() * 10_000 + (now.getMonth() + 1) * 100 + now.getDate();
}

function serverDay() {
  return 0;
}

export function useToday(): Date | null {
  const key = useSyncExternalStore(subscribe, localDay, serverDay);
  if (key === 0) {
    return null;
  }
  return new Date(Math.floor(key / 10_000), (Math.floor(key / 100) % 100) - 1, key % 100);
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + Math.round(months), date.getDate());
}

export function dayDiff(from: Date, to: Date): number {
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end - start) / 86_400_000);
}
