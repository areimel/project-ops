// The daily report, the pure part: when it is due, what goes in, and the report built from the model's draft, or
// without a model.
import {
  NEWS_AGENT_LIMITS, NEWS_IMPORTANCE, localDay, type NewsAssessment, type NewsImportance, type NewsReport,
  type NewsReportEntry, type NewsReportSection,
} from "../../../../../shared/ai/newsAgent";
import { line, text } from "../../../../../shared/collections/heal";
import type { NewsItemView } from "../../../../../shared/news/items";
import { clip } from "./promptText";
import { tidyReport } from "./schemas";
import { applyTriageRules } from "./triageCore";

const HOUR_MS = 3_600_000;

/** Reach back at least this far: a feed may date an item to midnight and list it hours later. */
export const REPORT_WINDOW_HOURS = 36;
/** After a longer break the report catches up, but no further than this. */
export const REPORT_MAX_WINDOW_DAYS = 7;

/** The sections, in the order shown. The first holds the alerts and nothing else. */
export const REPORT_SECTIONS = ["Needs attention", "Incidents and maintenance", "Releases", "Announcements", "Also noted"] as const;
export type ReportSectionTitle = (typeof REPORT_SECTIONS)[number];

/** One item of the report; its place in the list plus one is its key in the prompt. */
export interface ReportPick {
  item: NewsItemView;
  relevance: number;
  importance: NewsImportance;
  reason: string;    // "" when the item was not scored
  summary: string;   // the triage summary; "" when the item was not scored
}
export interface ReportSelection {
  items: ReportPick[];                       // most pressing first, at most NEWS_AGENT_LIMITS.reportItems
  counts: Record<NewsImportance, number>;    // everything in the window, noise and what the cap left out included
}
export interface ReportMeta { day: string; now: number; model: string }

/**
 * Due once the local hour has come and today has no report; an app started late in the day still gets one. A last
 * day in the future (the clock was set back) counts as done, so a wrong clock cannot order a report every minute.
 */
export function reportDue(now: number, reportHour: number, lastReportDay: string | null): boolean {
  if (new Date(now).getHours() < reportHour) return false;
  return lastReportDay === null || lastReportDay < localDay(now);
}

/**
 * What the report is written from: everything since the previous report (at least REPORT_WINDOW_HOURS, at most
 * REPORT_MAX_WINDOW_DAYS) and whatever is still open, without noise. An item the previous report had is left out,
 * unless it is open, or was under "Needs attention" there and is resolved now: that is told once. A `previous` of
 * today is the report being replaced, so it leaves nothing out. An item without an assessment counts as routine.
 */
export function pickForReport(
  items: readonly NewsItemView[], assessments: readonly NewsAssessment[], tracked: readonly string[],
  previous: NewsReport | null, now: number,
): ReportSelection {
  const before = previous !== null && previous.day < localDay(now) ? previous : null;
  const told = new Map(before?.sections.flatMap((s) => s.entries.map((e) => [e.itemId, s.title] as const)) ?? []);
  const since = Math.max(
    Math.min(before?.createdAt ?? now, now - REPORT_WINDOW_HOURS * HOUR_MS), now - REPORT_MAX_WINDOW_DAYS * 24 * HOUR_MS,
  );
  const scored = new Map(assessments.map((a) => [a.itemId, a]));
  const counts: Record<NewsImportance, number> = { alert: 0, notable: 0, routine: 0, noise: 0 };
  const picks: ReportPick[] = [];
  for (const item of items) {
    const over = item.state === "resolved" && told.get(item.id) === REPORT_SECTIONS[0];
    if (item.state !== "open" && !over && (item.publishedAt < since || told.has(item.id))) continue;
    const a = scored.get(item.id) ?? { relevance: 50, importance: "routine" as const, reason: "", summary: "" };
    const { relevance, importance, reason, summary } = applyTriageRules(a, item, tracked);
    counts[importance] += 1;
    if (importance !== "noise") picks.push({ item, relevance, importance, reason, summary });
  }
  const rank = (p: ReportPick): number => NEWS_IMPORTANCE.indexOf(p.importance);
  picks.sort((a, b) => rank(a) - rank(b) || b.relevance - a.relevance || b.item.publishedAt - a.item.publishedAt);
  return { items: picks.slice(0, NEWS_AGENT_LIMITS.reportItems), counts };
}

/** The section an item belongs in by its own facts. */
export function sectionFor(pick: ReportPick): ReportSectionTitle {
  if (pick.importance === "alert") return "Needs attention";
  if (pick.importance === "routine") return "Also noted";
  if (pick.item.kind === "release") return "Releases";
  return pick.item.kind === "announcement" ? "Announcements" : "Incidents and maintenance";
}

/** Plain text: the model's bold marks and item numbers mean nothing to the reader. */
const plain = (s: string): string => s.replace(/\*\*/g, "").replace(/\s\[\d{1,2}(?:,\s*\d{1,2})*\]/g, "");

function toEntry(pick: ReportPick, headline = "", summary = ""): NewsReportEntry {
  const { item } = pick;
  return {
    itemId: item.id,
    headline: clip(line(plain(headline), 1_000) || item.title, NEWS_AGENT_LIMITS.headline),
    summary: clip(text(plain(summary), 5_000) || pick.summary || item.summary, NEWS_AGENT_LIMITS.entrySummary),
    sourceName: item.sourceName,
    hasLink: item.hasLink,
  };
}

/** Filled sections in their fixed order, capped. */
function toSections(entries: ReadonlyMap<ReportSectionTitle, NewsReportEntry[]>): NewsReportSection[] {
  return REPORT_SECTIONS.slice(0, NEWS_AGENT_LIMITS.sections).flatMap((title) => {
    const list = entries.get(title) ?? [];
    return list.length > 0 ? [{ title, entries: list.slice(0, NEWS_AGENT_LIMITS.entries) }] : [];
  });
}

function countsLine({ items, counts }: ReportSelection): string {
  const parts = [
    ...(counts.alert > 0 ? [`${counts.alert} ${counts.alert === 1 ? "needs" : "need"} attention`] : []),
    ...(counts.notable > 0 ? [`${counts.notable} worth reading`] : []),
    ...(counts.routine > 0 ? [`${counts.routine} routine`] : []),
  ];
  const first = items[0] ? ` First: ${items[0].item.sourceName}, ${clip(items[0].item.title, 160)}` : "";
  return `${parts.join(", ")}.${first}`;
}

/**
 * The report without a model: the items by section, with their triage summaries. `why` completes "Written without a
 * model: …". Its `model` is "", which is how the page can tell.
 */
export function fallbackReport(picked: ReportSelection, meta: ReportMeta, why = "the model could not be reached"): NewsReport {
  if (picked.items.length === 0) return emptyReport(meta, picked.counts.noise);
  const entries = new Map<ReportSectionTitle, NewsReportEntry[]>();
  for (const pick of picked.items) {
    const title = sectionFor(pick);
    entries.set(title, [...(entries.get(title) ?? []), toEntry(pick)]);
  }
  const overview = `Written without a model: ${clip(line(why, 1_000), 300).replace(/\.$/, "")}. ${countsLine(picked)}`;
  return {
    day: meta.day, createdAt: meta.now, overview: clip(overview, NEWS_AGENT_LIMITS.overview),
    sections: toSections(entries), model: "", itemCount: picked.items.length,
  };
}

/** A day with nothing to report; no model is needed. `hidden` is the number of items left out as noise. */
export function emptyReport(meta: ReportMeta, hidden = 0): NewsReport {
  const rest = hidden > 0 ? ` ${hidden} ${hidden === 1 ? "item was" : "items were"} left out as not relevant.` : "";
  return { day: meta.day, createdAt: meta.now, overview: `Nothing to report from your news sources.${rest}`, sections: [], model: "", itemCount: 0 };
}

/**
 * The report from the model's draft. Keys go back to items (unknown ones and repeats are dropped), a title outside
 * REPORT_SECTIONS gives way to the item's own section, and "Needs attention" holds exactly the alerts: one the model
 * left out or filed elsewhere is put there. A draft with nothing usable gives the fallback report.
 */
export function buildReport(result: unknown, picked: ReportSelection, meta: ReportMeta): NewsReport {
  const draft = tidyReport(result);
  const used = new Set<ReportPick>();
  const entries = new Map<ReportSectionTitle, NewsReportEntry[]>();
  const add = (title: ReportSectionTitle, entry: NewsReportEntry): void => { entries.set(title, [...(entries.get(title) ?? []), entry]); };
  for (const section of draft?.sections ?? []) {
    const wanted = line(section.title, 200).toLowerCase();
    const named = REPORT_SECTIONS.find((t) => t.toLowerCase() === wanted);
    for (const { key, headline, summary } of section.entries) {
      const pick = picked.items[key - 1];
      if (!pick || used.has(pick)) continue;
      used.add(pick);
      const own = sectionFor(pick);
      const fits = named !== undefined && pick.importance !== "alert" && named !== "Needs attention";
      add(fits ? named : own, toEntry(pick, headline, summary));
    }
  }
  if (!draft || used.size === 0) return fallbackReport(picked, meta, "the model's answer could not be used");
  for (const pick of picked.items) if (pick.importance === "alert" && !used.has(pick)) add("Needs attention", toEntry(pick));
  return {
    day: meta.day, createdAt: meta.now,
    overview: clip(text(plain(draft.overview), 10_000) || countsLine(picked), NEWS_AGENT_LIMITS.overview),
    sections: toSections(entries), model: meta.model, itemCount: picked.items.length,
  };
}
