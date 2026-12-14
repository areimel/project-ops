// Pure schedule decisions shared by the usage and news refreshes (no electron). Tested in tests/main/scheduleCore.test.ts.

/** When the next scheduled run is due; null when off (interval 0 or less). Never in the past. */
export function nextRunAt(lastRunAt: number | null, intervalMs: number, now: number, firstDelayMs: number): number | null {
  if (!(intervalMs > 0)) return null;
  if (lastRunAt === null) return now + firstDelayMs;
  return Math.max(now, lastRunAt + intervalMs);
}

/** A scheduler tick runs when the refresh is on and the interval since the last run has passed. */
export function isRunDue(lastRunAt: number | null, intervalMs: number, now: number): boolean {
  if (!(intervalMs > 0)) return false;
  return lastRunAt === null || now >= lastRunAt + intervalMs;
}
