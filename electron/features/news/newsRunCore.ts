// Pure decisions of the news run and feed (no electron). Tested in tests/main/newsRunCore.test.ts.
import type { NewsFeed, NewsItem } from "../../../shared/news/items";
import { NEWS_LIMITS, type NewsSourceFields, type NewsSourcePatch } from "../../../shared/news/sources";
import { isFeatureOn } from "../../../shared/features";
import type { Settings } from "../../../shared/settings";
import { toItemView } from "./newsCore";

export const FIRST_RUN_DELAY_MS = 30_000;
export const CHECK_INTERVAL_MS = 60_000;
export const SOURCE_DEADLINE_MS = 45_000;   // one source: up to three requests of 15 s each
export const CONCURRENCY = 3;
/** One parse may take this long and this much memory before its worker is stopped. */
export const PARSE_TIMEOUT_MS = 5_000;
export const PARSE_MEMORY_MB = 256;
export const SLOW_PARSE_TEXT = "This source took too long to read, so it was stopped.";
/** Test runs the page may have going at once. */
export const MAX_TESTS = 2;
export const BUSY_TEXT = "A test is already running. Try again in a moment.";

/** The schedule interval in minutes: the setting, or 0 while the news feature (or Resources) is off. */
export const newsScheduleMinutes = (s: Pick<Settings, "newsRefreshMinutes" | "features">): number =>
  isFeatureOn("news", s.features) ? s.newsRefreshMinutes : 0;

export const newsIntervalMs = (minutes: number): number => minutes * 60_000;

const AT_KEYS = ["itemsAt", "titleAt", "linkAt", "dateAt", "summaryAt"] as const;
export type FeedTarget = Pick<NewsSourceFields, "kind" | "url" | "api" | "itemsAt" | "titleAt" | "linkAt" | "dateAt" | "summaryAt">;

/** Both records read the same feed the same way (what a fetched answer depends on). */
export function sameFeed(a: FeedTarget, b: FeedTarget): boolean {
  return a.kind === b.kind && a.url === b.url && a.api === b.api && AT_KEYS.every((k) => a[k] === b[k]);
}

/** A refresh may join a running one only when that one reads the same feed; otherwise it would be discarded and write nothing. */
export const canJoinRun = (going: FeedTarget | undefined, wanted: FeedTarget): boolean => going !== undefined && sameFeed(going, wanted);

/** The patch moves the source to another feed or reads it another way: stored items and errors belong to the old one. */
export function feedEdited(old: FeedTarget, patch: NewsSourcePatch): boolean {
  if (patch.url !== undefined && patch.url !== old.url) return true;
  if (patch.api !== undefined && patch.api !== old.api) return true;
  return AT_KEYS.some((k) => patch[k] !== undefined && patch[k] !== old[k]);
}

/** Which sources a refresh covers: `id` (even when disabled; null when missing) or every enabled one. */
export function refreshTargets<T extends { id: string; enabled: boolean }>(list: readonly T[], id: string | null): T[] | null {
  if (id === null) return list.filter((s) => s.enabled);
  const one = list.find((s) => s.id === id);
  return one ? [one] : null;
}

/** A scheduler tick refreshes when something is enabled and the interval has passed (0 = off). */
export function shouldRunNews(lastRunAt: number | null, minutes: number, now: number, enabledCount: number): boolean {
  const ms = newsIntervalMs(minutes);
  if (!(ms > 0) || enabledCount === 0) return false;
  return lastRunAt === null || now >= lastRunAt + ms;
}

/** Items of enabled sources only (a switched-off source raises no attention), newest first, named as the source is now. */
export function buildFeed(
  items: readonly NewsItem[], sources: ReadonlyArray<{ id: string; name: string; enabled: boolean }>, seenAt: number | null,
  limit: number = NEWS_LIMITS.view,
): NewsFeed {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const sorted = [...items].sort((a, b) => b.publishedAt - a.publishedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const out: NewsFeed["items"] = [];
  for (const it of sorted) {
    if (out.length >= limit) break;
    const s = byId.get(it.sourceId);
    if (s?.enabled) out.push(toItemView(it, s.name));
  }
  return { items: out, seenAt };
}
