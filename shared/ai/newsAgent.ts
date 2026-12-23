// The AI News Agent's stored results: one assessment per news item (relevance, importance, a short summary) and
// one report per local day. Both are caches like the news items: main only, never exported, reset clears them.
import { isObject, line, oneOf, text } from "../collections/heal";

export const NEWS_IMPORTANCE = ["alert", "notable", "routine", "noise"] as const;
export type NewsImportance = (typeof NEWS_IMPORTANCE)[number];

export const NEWS_AGENT_LIMITS = {
  reason: 200, summary: 400, batch: 20, triagePerRun: 100, reports: 30, reportItems: 40,
  headline: 160, entrySummary: 500, overview: 1200, sections: 6, sectionTitle: 60, entries: 12,
  articleChars: 24_000, interests: 1000,
} as const;

/** The daily report's sections, in the order shown. The first holds the alerts and nothing else. */
export const REPORT_SECTIONS = ["Needs attention", "Incidents and maintenance", "Releases", "Announcements", "Also noted"] as const;

/** What the page gets for one item. */
export interface NewsAssessment {
  itemId: string;
  relevance: number;          // 0..100, to the owner's stack, services and interests
  importance: NewsImportance; // alert = act or look now; notable = worth reading; routine; noise = hide by default
  reason: string;             // one line: why
  summary: string;            // one or two sentences in plain words
  assessedAt: number;
}

/** One model verdict, healed: null when it is not usable. */
export function healAssessment(raw: unknown): Omit<NewsAssessment, "itemId" | "assessedAt"> | null {
  if (!isObject(raw)) return null;
  const r = typeof raw.relevance === "number" && Number.isFinite(raw.relevance) ? Math.round(Math.min(100, Math.max(0, raw.relevance))) : null;
  if (r === null || !NEWS_IMPORTANCE.includes(raw.importance as NewsImportance)) return null;
  return {
    relevance: r,
    importance: oneOf(raw.importance, NEWS_IMPORTANCE, "routine"),
    reason: line(raw.reason, NEWS_AGENT_LIMITS.reason),
    summary: text(raw.summary, NEWS_AGENT_LIMITS.summary),
  };
}

export interface NewsReportEntry {
  itemId: string | null;      // the news item it is about (`news:open` takes it); null when the item is gone
  headline: string;
  summary: string;
  sourceName: string;
  hasLink: boolean;
}
export interface NewsReportSection { title: string; entries: NewsReportEntry[] }
export interface NewsReport {
  day: string;                // local calendar day YYYY-MM-DD
  createdAt: number;
  overview: string;           // the lead: what matters today, in a short paragraph
  sections: NewsReportSection[];
  model: string;              // "<profile name> (<model>)"
  itemCount: number;          // how many items it was written from
}

/** One numbered source of a research brief, as `[n]` in its text; `itemId` opens it (`news:open`), null = no link. */
export interface NewsResearchSource { n: number; title: string; itemId: string | null }

export interface NewsAgentState {
  triageRunning: boolean;
  reportRunning: boolean;
  lastTriageAt: number | null;
  lastError: string | null;   // owner-readable, from the last run that failed
  lastErrorRun: "triage" | "report" | null;   // which run `lastError` is from
}
