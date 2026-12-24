export function deviationPercent(plan: number | null, fact: number | null): number | null {
  return !plan || fact === null ? null : ((fact - plan) / plan) * 100;
}
