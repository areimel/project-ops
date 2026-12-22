import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  assessedIdsIn, clearNewsAgentIn, latestReportIn, listAssessmentsIn, reportForDayIn, saveAssessmentsIn, saveReportIn,
} from "../../electron/store/newsAgentStoreCore";
import { clearItemsIn, replaceSourceItemsIn } from "../../electron/store/newsItemsCore";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { NEWS_AGENT_LIMITS, type NewsAssessment, type NewsReport } from "../../shared/ai/newsAgent";
import type { NewsItem } from "../../shared/news/items";

const SOURCE = "a".repeat(16);
const iid = (n: number): string => n.toString(16).padStart(16, "0");
const item = (n: number, title = "T"): NewsItem => ({
  id: iid(n), sourceId: SOURCE, guid: `g${n}`, title, url: null, summary: "", kind: "release", state: null, publishedAt: n, fetchedAt: 1,
});
const verdict = (n: number, over: Partial<NewsAssessment> = {}): NewsAssessment => ({
  itemId: iid(n), relevance: 50, importance: "routine", reason: "r", summary: "s", assessedAt: 100, ...over,
});
const report = (day: string, overview = "o"): NewsReport => ({ day, createdAt: 1, overview, sections: [], model: "m", itemCount: 0 });

function setup(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  configure(db); migrate(db);
  db.prepare("INSERT INTO news_sources (id, created_at, updated_at, position, name, kind, url) VALUES (?, 1, 1, 0, 'F', 'rss', 'https://x.example.com/f')").run(SOURCE);
  replaceSourceItemsIn(db, SOURCE, [item(1), item(2)]);
  return db;
}

describe("news agent storage", () => {
  it("upserts, and skips a verdict whose item is gone without losing the rest", () => {
    const db = setup();
    saveAssessmentsIn(db, [verdict(1), verdict(7), verdict(2)]);
    saveAssessmentsIn(db, [verdict(1, { relevance: 90, importance: "alert" })]);
    expect([...assessedIdsIn(db)].sort()).toEqual([iid(1), iid(2)]);
    expect(listAssessmentsIn(db).find((a) => a.itemId === iid(1))).toEqual(verdict(1, { relevance: 90, importance: "alert" }));
  });

  it("a refresh keeps the verdicts of items that stay, and drops those of items that leave", () => {
    const db = setup();
    saveAssessmentsIn(db, [verdict(1), verdict(2)]);
    replaceSourceItemsIn(db, SOURCE, [item(1, "Changed"), item(3)]);
    expect([...assessedIdsIn(db)]).toEqual([iid(1)]);
  });

  it("verdicts go with their items when the cache or the source is emptied", () => {
    const db = setup();
    saveAssessmentsIn(db, [verdict(1)]);
    clearItemsIn(db);
    expect(listAssessmentsIn(db)).toEqual([]);
    replaceSourceItemsIn(db, SOURCE, [item(1)]);
    saveAssessmentsIn(db, [verdict(1)]);
    db.prepare("DELETE FROM news_sources").run();
    expect(listAssessmentsIn(db)).toEqual([]);
  });

  it("keeps one report a day and only the newest days", () => {
    const db = setup();
    const day = (n: number): string => `2026-${String(Math.floor(n / 28) + 1).padStart(2, "0")}-${String((n % 28) + 1).padStart(2, "0")}`;
    for (let n = 0; n < NEWS_AGENT_LIMITS.reports + 2; n++) saveReportIn(db, report(day(n)));
    saveReportIn(db, report(day(31), "again"));
    expect((db.prepare("SELECT COUNT(*) AS n FROM ai_reports").get() as { n: number }).n).toBe(NEWS_AGENT_LIMITS.reports);
    expect(reportForDayIn(db, day(0))).toBeNull();
    expect(latestReportIn(db)).toEqual(report(day(31), "again"));
    saveAssessmentsIn(db, [verdict(1)]);
    clearNewsAgentIn(db);
    expect(latestReportIn(db)).toBeNull();
    expect(listAssessmentsIn(db)).toEqual([]);
  });
});
