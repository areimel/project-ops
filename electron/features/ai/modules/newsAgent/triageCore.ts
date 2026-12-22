// Triage, the pure part: which items to score, the batches, the model's verdicts read back, and the rules that hold
// whatever the model said.
import { NEWS_AGENT_LIMITS, healAssessment, type NewsAssessment } from "../../../../../shared/ai/newsAgent";
import type { NewsItemView } from "../../../../../shared/news/items";
import { isTrackedSource } from "./ownerContext";
import { tidyTriage } from "./schemas";

const DAY_MS = 86_400_000;

/**
 * Older items are not scored. "Worth reading this week" cannot hold for them, and a new source brings up to 100
 * items from 90 days: 14 days covers a holiday away and keeps the first run to a few calls.
 */
export const TRIAGE_MAX_AGE_DAYS = 14;

/** Below this relevance nothing is an alert. The triage prompt names the same number. */
export const LOW_RELEVANCE = 25;

const newest = (a: NewsItemView, b: NewsItemView): number => b.publishedAt - a.publishedAt;

/** The items to score now: open incidents and maintenance of any age first, then recent ones, newest first. */
export function pickForTriage(items: readonly NewsItemView[], assessedIds: ReadonlySet<string>, now: number): NewsItemView[] {
  const cutoff = now - TRIAGE_MAX_AGE_DAYS * DAY_MS;
  return items
    .filter((i) => !assessedIds.has(i.id) && (i.state === "open" || i.publishedAt >= cutoff))
    .sort((a, b) => Number(b.state === "open") - Number(a.state === "open") || newest(a, b))
    .slice(0, NEWS_AGENT_LIMITS.triagePerRun);
}

export function triageBatches(items: readonly NewsItemView[]): NewsItemView[][] {
  const out: NewsItemView[][] = [];
  for (let i = 0; i < items.length; i += NEWS_AGENT_LIMITS.batch) out.push(items.slice(i, i + NEWS_AGENT_LIMITS.batch));
  return out;
}

/**
 * The rules that hold whatever the model said. Safe to apply again, and worth applying on every read: an item's
 * state changes after it was scored, so an alert steps down by itself when its incident is resolved.
 *
 * An open incident at a service the owner uses is an alert even if the model disagrees: a missed outage costs more
 * than one extra row. The way out is a relevance under LOW_RELEVANCE, which the prompt keeps for incidents limited to
 * a region or product the owner does not use (Cloudflare has one of those open most days); those are notable.
 */
export function applyTriageRules<T extends Pick<NewsAssessment, "relevance" | "importance">>(
  assessment: T, item: Pick<NewsItemView, "kind" | "state" | "sourceName">, tracked: readonly string[],
): T {
  const relevance = Number.isFinite(assessment.relevance) ? Math.round(Math.min(100, Math.max(0, assessment.relevance))) : 0;
  let { importance } = assessment;
  const outage = item.kind === "incident" || item.kind === "maintenance";
  if (item.kind === "incident" && item.state === "open" && isTrackedSource(item.sourceName, tracked)) importance = "alert";
  if (outage && item.state === "open" && importance === "noise") importance = "routine";
  if (importance === "alert" && (relevance < LOW_RELEVANCE || (outage && item.state === "resolved"))) importance = "notable";
  return { ...assessment, relevance, importance };
}

/**
 * The verdicts of one batch, by item id. `result` is what objectWith returned, or anything. Keys are 1 to n in batch
 * order; unknown keys, repeats (the first counts) and unusable verdicts are dropped, and the rules are applied.
 */
export function parseTriage(result: unknown, batch: readonly NewsItemView[], tracked: readonly string[], now: number): NewsAssessment[] {
  const out = new Map<string, NewsAssessment>();
  for (const verdict of tidyTriage(result)?.items ?? []) {
    const item = batch[verdict.key - 1];
    const healed = healAssessment(verdict);
    if (!item || !healed || out.has(item.id)) continue;
    out.set(item.id, applyTriageRules({ itemId: item.id, ...healed, assessedAt: now }, item, tracked));
  }
  return [...out.values()];
}
