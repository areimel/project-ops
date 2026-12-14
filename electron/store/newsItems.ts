// The news item cache: plain SQL over `news_items` (rows go with their source, ON DELETE CASCADE) and the "seen"
// marker in `meta`. Main only. Reads work on a newer database; writes are skipped there (the file is read-only).
import type { NewsItem } from "../../shared/news/items";
import { getDb, isDbNewer } from "./db";
import {
  clearItemsIn, clearSeenAtIn, getItemIn, getSeenAtIn, itemsOfIn, listItemsIn, replaceSourceItemsIn, setSeenAtIn,
} from "./newsItemsCore";

export const listItems = (limit: number): NewsItem[] => listItemsIn(getDb(), limit);
export const itemsOf = (sourceId: string): NewsItem[] => itemsOfIn(getDb(), sourceId);
export const getItem = (id: string): NewsItem | null => getItemIn(getDb(), id);

/** One transaction; false (nothing written) when the stored rows already equal `items`. */
export function replaceSourceItems(sourceId: string, items: readonly NewsItem[]): boolean {
  if (isDbNewer()) return false;
  return replaceSourceItemsIn(getDb(), sourceId, items);
}

/** Reset: the cache empties (a newer file is moved aside whole by resetData). */
export function clearItems(): void {
  if (isDbNewer()) return;
  clearItemsIn(getDb());
}

export const getSeenAt = (): number | null => getSeenAtIn(getDb());
export function setSeenAt(t: number): void {
  if (isDbNewer()) return;
  setSeenAtIn(getDb(), t);
}
export function clearSeenAt(): void {
  if (isDbNewer()) return;
  clearSeenAtIn(getDb());
}
