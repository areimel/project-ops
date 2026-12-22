// SQL for the news agent's caches (`news_assessments`, `ai_reports`). Takes a database handle, never imports electron.
import type { DatabaseSync } from "node:sqlite";
import { NEWS_AGENT_LIMITS, type NewsAssessment, type NewsImportance, type NewsReport } from "../../shared/ai/newsAgent";
import { isObject } from "../../shared/collections/heal";
import { transaction } from "./sql/dbCore";

interface Row { item_id: string; relevance: number; importance: NewsImportance; reason: string; summary: string; assessed_at: number }

export function listAssessmentsIn(db: DatabaseSync): NewsAssessment[] {
  const rows = db.prepare("SELECT item_id, relevance, importance, reason, summary, assessed_at FROM news_assessments ORDER BY assessed_at DESC, item_id")
    .all() as unknown as Row[];
  return rows.map((r) => ({
    itemId: r.item_id, relevance: r.relevance, importance: r.importance, reason: r.reason, summary: r.summary, assessedAt: r.assessed_at,
  }));
}

export function assessedIdsIn(db: DatabaseSync): Set<string> {
  const rows = db.prepare("SELECT item_id FROM news_assessments").all() as { item_id: string }[];
  return new Set(rows.map((r) => r.item_id));
}

/** Upsert in one transaction. A verdict for an item that has left the cache meanwhile is skipped. */
export function saveAssessmentsIn(db: DatabaseSync, list: readonly NewsAssessment[]): void {
  transaction(db, () => {
    const put = db.prepare(
      `INSERT INTO news_assessments (item_id, relevance, importance, reason, summary, assessed_at)
       SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM news_items WHERE id = ?)
       ON CONFLICT(item_id) DO UPDATE SET relevance = excluded.relevance, importance = excluded.importance,
         reason = excluded.reason, summary = excluded.summary, assessed_at = excluded.assessed_at`,
    );
    for (const a of list) put.run(a.itemId, a.relevance, a.importance, a.reason, a.summary, a.assessedAt, a.itemId);
  });
}

/** null when the stored JSON is not a report. */
function toReport(json: string): NewsReport | null {
  try {
    const r: unknown = JSON.parse(json);
    return isObject(r) && typeof r.day === "string" && Array.isArray(r.sections) ? (r as unknown as NewsReport) : null;
  } catch { return null; }
}

/** The newest readable report. */
export function latestReportIn(db: DatabaseSync): NewsReport | null {
  for (const row of db.prepare("SELECT json FROM ai_reports ORDER BY day DESC").all() as { json: string }[]) {
    const report = toReport(row.json);
    if (report !== null) return report;
  }
  return null;
}

export function reportForDayIn(db: DatabaseSync, day: string): NewsReport | null {
  const row = db.prepare("SELECT json FROM ai_reports WHERE day = ?").get(day) as { json: string } | undefined;
  return row === undefined ? null : toReport(row.json);
}

/** One report per day; only the newest days are kept. */
export function saveReportIn(db: DatabaseSync, report: NewsReport): void {
  transaction(db, () => {
    db.prepare(
      "INSERT INTO ai_reports (day, created_at, json) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET created_at = excluded.created_at, json = excluded.json",
    ).run(report.day, report.createdAt, JSON.stringify(report));
    db.prepare("DELETE FROM ai_reports WHERE day NOT IN (SELECT day FROM ai_reports ORDER BY day DESC LIMIT ?)").run(NEWS_AGENT_LIMITS.reports);
  });
}

export function clearNewsAgentIn(db: DatabaseSync): void {
  transaction(db, () => {
    db.prepare("DELETE FROM news_assessments").run();
    db.prepare("DELETE FROM ai_reports").run();
  });
}
