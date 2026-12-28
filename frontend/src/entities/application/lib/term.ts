const SMALLEST_SHARE = 0.04;

export function termShare(startedAt: string, dueAt: string, now: Date): number {
  const start = new Date(startedAt).getTime();
  const length = new Date(dueAt).getTime() - start;
  if (length <= 0) {
    return 1;
  }
  return Math.min(Math.max((now.getTime() - start) / length, SMALLEST_SHARE), 1);
}
