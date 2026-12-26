export function deviationPercent(plan: number | null, fact: number | null): number | null {
  return !plan || fact === null ? null : ((fact - plan) / Math.abs(plan)) * 100;
}
