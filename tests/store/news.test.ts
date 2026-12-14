import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createCollection } from "../../electron/store/collectionCore";
import { TABLE_DEFS } from "../../electron/store/mappers";
import {
  clearItemsIn, clearSeenAtIn, getItemIn, getSeenAtIn, itemsOfIn, listItemsIn, replaceSourceItemsIn, setSeenAtIn,
} from "../../electron/store/newsItemsCore";
import { configure, migrate, userVersion } from "../../electron/store/sql/dbCore";
import { createSqlIo } from "../../electron/store/sql/sqlIo";
import type { NewsItem } from "../../shared/news/items";
import { newsSourceSpec } from "../../shared/news/sources";

function setup() {
  const db = new DatabaseSync(":memory:");
  configure(db); migrate(db);
  const open = () => createCollection(newsSourceSpec, createSqlIo({ db: () => db, def: TABLE_DEFS["news-sources"], version: 1, newer: () => false }));
  return { db, open };
}
const item = (n: number, sourceId: string, over: Partial<NewsItem> = {}): NewsItem => ({
  id: n.toString(16).padStart(16, "0"), sourceId, guid: `g${n}`, title: `T${n}`, url: `https://x.example.com/${n}`, summary: "s",
  kind: "release", state: null, publishedAt: 1000 + n, fetchedAt: 5000, ...over,
});
const src = { name: "Feed", kind: "rss" as const, url: "https://x.example.com/feed.xml" };

describe("news storage", () => {
  it("migration 005 applies", () => {
    const { db } = setup();
    expect(userVersion(db)).toBeGreaterThanOrEqual(5);
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["news_sources", "news_items"]));
  });

  it("round-trips a source, including enabled false and nulls", () => {
    const { open } = setup();
    const made = open().create({ ...src, enabled: false, itemKind: "incident", lastError: "Timed out.", lastFetchedAt: 99 });
    const plain = open().create({ ...src, kind: "json", titleAt: "title", itemsAt: "data.items" });
    const back = open().list();
    expect(back).toEqual([made, plain]);
    expect(back[0].enabled).toBe(false);
    expect(back[1].enabled).toBe(true);
    expect(back[1].lastError).toBeNull();
    expect(back[1].lastFetchedAt).toBeNull();
    expect(back[1].titleAt).toBe("title");
  });

  it("lists items newest first with ties by fetched_at then id", () => {
    const { db, open } = setup();
    const s = open().create(src);
    replaceSourceItemsIn(db, s.id, [
      item(1, s.id), item(2, s.id, { publishedAt: 3000 }), item(3, s.id, { publishedAt: 3000, fetchedAt: 6000 }),
      item(4, s.id, { publishedAt: 3000, fetchedAt: 6000 }),
    ]);
    expect(listItemsIn(db, 10).map((i) => i.id.slice(-1))).toEqual(["3", "4", "2", "1"]);
    expect(listItemsIn(db, 2)).toHaveLength(2);
    expect(itemsOfIn(db, s.id)).toHaveLength(4);
    expect(getItemIn(db, item(2, s.id).id)?.title).toBe("T2");
    expect(getItemIn(db, "ffffffffffffffff")).toBeNull();
  });

  it("round-trips null url and state, and an open incident", () => {
    const { db, open } = setup();
    const s = open().create(src);
    const a = item(1, s.id, { url: null, kind: "incident", state: "open" });
    replaceSourceItemsIn(db, s.id, [a]);
    expect(itemsOfIn(db, s.id)).toEqual([a]);
  });

  it("replaceSourceItems detects a no-op and replaces only that source", () => {
    const { db, open } = setup();
    const a = open().create(src);
    const b = open().create(src);
    expect(replaceSourceItemsIn(db, a.id, [item(1, a.id), item(2, a.id)])).toBe(true);
    expect(replaceSourceItemsIn(db, b.id, [item(3, b.id)])).toBe(true);
    expect(replaceSourceItemsIn(db, a.id, [item(2, a.id), item(1, a.id)])).toBe(false);
    expect(replaceSourceItemsIn(db, a.id, [item(1, a.id)])).toBe(true);
    expect(replaceSourceItemsIn(db, a.id, [item(1, a.id, { state: "resolved" })])).toBe(true);
    expect(itemsOfIn(db, a.id).map((i) => i.state)).toEqual(["resolved"]);
    expect(itemsOfIn(db, b.id)).toHaveLength(1);
  });

  it("items go with their source, and clearItems empties the cache", () => {
    const { db, open } = setup();
    const c = open();
    const a = c.create(src);
    const b = c.create(src);
    replaceSourceItemsIn(db, a.id, [item(1, a.id)]);
    replaceSourceItemsIn(db, b.id, [item(2, b.id)]);
    c.update(a.id, { name: "Renamed" });
    expect(listItemsIn(db, 10)).toHaveLength(2);
    c.remove(a.id);
    expect(listItemsIn(db, 10).map((i) => i.sourceId)).toEqual([b.id]);
    clearItemsIn(db);
    expect(listItemsIn(db, 10)).toEqual([]);
  });

  it("keeps the seen marker in meta", () => {
    const { db } = setup();
    expect(getSeenAtIn(db)).toBeNull();
    setSeenAtIn(db, 1234567890123);
    expect(getSeenAtIn(db)).toBe(1234567890123);
    setSeenAtIn(db, 5);
    expect(getSeenAtIn(db)).toBe(5);
    clearSeenAtIn(db);
    expect(getSeenAtIn(db)).toBeNull();
  });
});
