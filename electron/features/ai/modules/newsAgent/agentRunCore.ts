// The runner's pure decisions: joining a run, when to stop or to try again, what the page reads, and when a failure
// means the server's context is too small. No electron, no I/O. Tested in tests/main/newsAgentRun.test.ts.
import type { NewsAssessment } from "../../../../../shared/ai/newsAgent";
import type { NewsItemView } from "../../../../../shared/news/items";
import { applyTriageRules } from "./triageCore";

export const REPORT_FIRST_DELAY_MS = 90_000;
export const REPORT_CHECK_MS = 60_000;
export const REPORT_RETRY_MS = 3_600_000;
export const MAX_FAILED_BATCHES = 2;          // in a row; then the run stops
export const SHORT_ARTICLE_CHARS = 8_000;     // the article on the second try, for a small context
export const SOURCES_KEPT = 20;               // research source lists remembered

export interface SingleFlight<T> {
  run(start: () => Promise<T>): Promise<T>;   // a call while one runs gets that one's promise
  running(): boolean;
  reset(): void;                              // forget the running one; the next call starts its own
}

/** One run at a time: a paid model call is joined, never superseded. */
export function singleFlight<T>(): SingleFlight<T> {
  let going: Promise<T> | null = null;
  return {
    run(start) {
      if (going) return going;
      const p = start();
      going = p;
      const clear = (): void => { if (going === p) going = null; };
      p.then(clear, clear);
      return p;
    },
    running: () => going !== null,
    reset() { going = null; },
  };
}

/** The count of failed batches in a row after one more. */
export const nextStreak = (streak: number, ok: boolean): number => (ok ? 0 : streak + 1);
export const stopsRun = (streak: number): boolean => streak >= MAX_FAILED_BATCHES;

/** A scheduled report that failed waits an hour. A failure "in the future" (clock set back) does not hold it. */
export const mayAutoReport = (now: number, failedAt: number | null): boolean =>
  failedAt === null || now < failedAt || now - failedAt >= REPORT_RETRY_MS;

/** What the page reads: the verdicts for the items it is shown, with the rules applied to each item as it is now. */
export function currentAssessments(
  stored: readonly NewsAssessment[], items: readonly NewsItemView[], tracked: readonly string[],
): NewsAssessment[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return stored.flatMap((a) => {
    const item = byId.get(a.itemId);
    return item ? [applyTriageRules(a, item, tracked)] : [];
  });
}

/** Does a failed call's text say the prompt did not fit the model's context? */
export const isContextOverflow = (message: string): boolean =>
  /context.{0,20}(length|window|size)|maximum context|(exceed|over).{0,30}context|prompt is too long|too many (input )?tokens|n_ctx/i
    .test(message);
