// What the News section and its rows say, decided from the data. Pure: no React, no DOM, no clock.
import type { NewsItemView } from "../../../../shared/news/items";
import { NEWS_ITEM_KIND_LABELS, NEWS_LIMITS, type NewsSourceView } from "../../../../shared/news/sources";
import { relativeTime, newsFiltersActive, type NewsFilters } from "./newsModel";

/** Rows the section draws before "Show all". */
export const NEWS_LIST_CAP = 50;

/** "Incident, open", "Maintenance, resolved"; a kind with no state is just its name. */
export function kindLabel(item: Pick<NewsItemView, "kind" | "state">): string {
  const name = NEWS_ITEM_KIND_LABELS[item.kind];
  return item.state === null ? name : `${name}, ${item.state}`;
}

/** The first `cap` items, or all of them once the owner asks. `hidden` is how many "Show all" would add. */
export function capRows<T>(items: readonly T[], showAll: boolean, cap: number = NEWS_LIST_CAP): { shown: T[]; hidden: number } {
  if (showAll || items.length <= cap) return { shown: [...items], hidden: 0 };
  return { shown: items.slice(0, cap), hidden: items.length - cap };
}

/** "1 source could not be read", "2 sources could not be read"; "" for none. Counts enabled sources only. */
export function errorLine(sources: readonly NewsSourceView[]): string {
  const n = sources.filter((s) => s.enabled && s.lastError !== null).length;
  if (n === 0) return "";
  return `${n} ${n === 1 ? "source" : "sources"} could not be read`;
}

export const hasEnabledSource = (sources: readonly NewsSourceView[]): boolean => sources.some((s) => s.enabled);

/** Refresh is offered when something would be fetched and nothing is running. */
export const canRefreshNews = (sources: readonly NewsSourceView[], running: boolean): boolean => hasEnabledSource(sources) && !running;

export const canAddNewsSource = (sources: readonly NewsSourceView[]): boolean => sources.length < NEWS_LIMITS.max;

export type NewsBody = "no-sources" | "all-off" | "waiting" | "no-match" | "list";

/** Which body the section shows. */
export function newsBody(sources: readonly NewsSourceView[], total: number, shown: number, filters: NewsFilters): NewsBody {
  if (sources.length === 0) return "no-sources";
  if (total === 0) return hasEnabledSource(sources) ? "waiting" : "all-off";
  if (shown === 0 && newsFiltersActive(filters)) return "no-match";
  return "list";
}

/** "Last refresh 5 min ago", or "Not refreshed yet". */
export const refreshLabel = (lastRunAt: number | null, now: number): string =>
  lastRunAt === null ? "Not refreshed yet" : `Last refresh ${relativeTime(lastRunAt, now)}`;

/** The "N new" count shown in the head, or "" for none. */
export const newLabel = (n: number): string => (n > 0 ? `${n} new` : "");

/** The "already marked" flag after the new count changed: nothing new means the last batch was taken in, so a later batch may be marked. */
export const markedAfterCount = (newItems: number, alreadyMarked: boolean): boolean => newItems > 0 && alreadyMarked;

/** Mark seen once per batch of new items, and only when something is new. */
export const shouldMarkSeen = (newItems: number, alreadyMarked: boolean): boolean => newItems > 0 && !alreadyMarked;
