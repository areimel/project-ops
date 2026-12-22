// SQL for the news item cache (`news_items`) and the "seen" marker. Takes a database handle, never imports electron.
import type { DatabaseSync } from "node:sqlite";
import type { NewsItem } from "../../shared/news/items";
import { getMeta, setMeta, transaction } from "./sql/dbCore";

const SEEN_KEY = "news_seen_at";
const COLS = "id, source_id, guid, title, url, summary, kind, state, published_at, fetched_at";
const ORDER = "ORDER BY published_at DESC, fetched_at DESC, id";

interface Row {
  id: string; source_id: string; guid: string; title: string; url: string | null; summary: string;
  kind: NewsItem["kind"]; state: NewsItem["state"]; published_at: number; fetched_at: number;
}

const toItem = (r: Row): NewsItem => ({
  id: r.id, sourceId: r.source_id, guid: r.guid, title: r.title, url: r.url, summary: r.summary,
  kind: r.kind, state: r.state, publishedAt: r.published_at, fetchedAt: r.fetched_at,
});

export function listItemsIn(db: DatabaseSync, limit: number): NewsItem[] {
  return (db.prepare(`SELECT ${COLS} FROM news_items ${ORDER} LIMIT ?`).all(limit) as unknown as Row[]).map(toItem);
}

export function itemsOfIn(db: DatabaseSync, sourceId: string): NewsItem[] {
  return (db.prepare(`SELECT ${COLS} FROM news_items WHERE source_id = ? ${ORDER}`).all(sourceId) as unknown as Row[]).map(toItem);
}

export function getItemIn(db: DatabaseSync, id: string): NewsItem | null {
  const row = db.prepare(`SELECT ${COLS} FROM news_items WHERE id = ?`).get(id) as unknown as Row | undefined;
  return row === undefined ? null : toItem(row);
}

const sameItem = (a: NewsItem, b: NewsItem): boolean =>
  a.id === b.id && a.sourceId === b.sourceId && a.guid === b.guid && a.title === b.title && a.url === b.url && a.summary === b.summary &&
  a.kind === b.kind && a.state === b.state && a.publishedAt === b.publishedAt && a.fetchedAt === b.fetchedAt;

/** The source's rows become exactly `items`, in one transaction. False (and no write) when they already are. */
export function replaceSourceItemsIn(db: DatabaseSync, sourceId: string, items: readonly NewsItem[]): boolean {
  const have = new Map(itemsOfIn(db, sourceId).map((i) => [i.id, i]));
  if (have.size === items.length && items.every((i) => { const h = have.get(i.id); return h !== undefined && sameItem(h, i); })) return false;
  // A kept item is updated in place, never deleted and re-inserted: its assessment would cascade away with it.
  const keep = new Set(items.map((i) => i.id));
  const set = COLS.split(", ").slice(1).map((c) => `${c} = excluded.${c}`).join(", ");
  transaction(db, () => {
    const del = db.prepare("DELETE FROM news_items WHERE id = ?");
    for (const id of have.keys()) if (!keep.has(id)) del.run(id);
    const put = db.prepare(`INSERT INTO news_items (${COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ${set}`);
    // A verdict given while an incident was open is stale once it is over (and the reverse): it is scored again.
    const stale = db.prepare("DELETE FROM news_assessments WHERE item_id = ?");
    for (const i of items) if (have.has(i.id) && have.get(i.id)!.state !== i.state) stale.run(i.id);
    for (const i of items) put.run(i.id, sourceId, i.guid, i.title, i.url, i.summary, i.kind, i.state, i.publishedAt, i.fetchedAt);
  });
  return true;
}

export function clearItemsIn(db: DatabaseSync): void {
  db.prepare("DELETE FROM news_items").run();
}

export function getSeenAtIn(db: DatabaseSync): number | null {
  const v = getMeta(db, SEEN_KEY);
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function setSeenAtIn(db: DatabaseSync, t: number): void {
  setMeta(db, SEEN_KEY, String(t));
}

export function clearSeenAtIn(db: DatabaseSync): void {
  db.prepare("DELETE FROM meta WHERE key = ?").run(SEEN_KEY);
}
