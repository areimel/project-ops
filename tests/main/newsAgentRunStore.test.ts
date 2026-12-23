import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createCollection } from "../../electron/store/collectionCore";
import { TABLE_DEFS } from "../../electron/store/mappers";
import { assessedIdsIn, saveAssessmentsIn } from "../../electron/store/newsAgentStoreCore";
import { replaceSourceItemsIn } from "../../electron/store/newsItemsCore";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { createSqlIo } from "../../electron/store/sql/sqlIo";
import type { NewsItem } from "../../shared/news/items";
import { newsSourceSpec } from "../../shared/news/sources";

describe("a refresh and the stored verdicts", () => {
  it("drops the verdict of an item whose state changed and keeps the others", () => {
    const db = new DatabaseSync(":memory:");
    configure(db); migrate(db);
    const sources = createCollection(newsSourceSpec, createSqlIo({ db: () => db, def: TABLE_DEFS["news-sources"], version: 1, newer: () => false }));
    const source = sources.create({ name: "Status", kind: "rss", url: "https://x.example.com/feed.xml" });
    const item = (n: number, over: Partial<NewsItem> = {}): NewsItem => ({
      id: n.toString(16).padStart(16, "0"), sourceId: source.id, guid: `g${n}`, title: `T${n}`, url: null, summary: "s",
      kind: "incident", state: "open", publishedAt: 1000 + n, fetchedAt: 5000, ...over,
    });
    replaceSourceItemsIn(db, source.id, [item(1), item(2)]);
    saveAssessmentsIn(db, [1, 2].map((n) => ({ itemId: item(n).id, relevance: 90, importance: "alert" as const, reason: "", summary: "", assessedAt: 1 })));
    replaceSourceItemsIn(db, source.id, [item(1, { state: "resolved" }), item(2, { title: "edited" })]);
    expect([...assessedIdsIn(db)]).toEqual([item(2).id]);
  });
});
