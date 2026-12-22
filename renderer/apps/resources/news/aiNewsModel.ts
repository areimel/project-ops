// What the AI News Agent's results change on screen: importance marks, the "For you" view, the report's labels and
// the dashboard's alert rows. Pure: no React, no DOM, no clock (every time-based function takes `now`).
import { REPORT_SECTIONS, type NewsAgentState, type NewsAssessment, type NewsImportance, type NewsReport } from "../../../../shared/ai/newsAgent";
import { localDayKey } from "../../../../shared/projects/record";
import type { NewsItemView } from "../../../../shared/news/items";
import type { StatusTone } from "../../../components/common/StatusDot";
import { plural } from "../../../utils/plural";
import type { AttentionItem } from "../../dashboard/intelModel";
import { isOpenIncident, orderNews, STRIP_DAYS } from "./newsModel";

export type AssessmentMap = ReadonlyMap<string, NewsAssessment>;
export const NO_ASSESSMENTS: AssessmentMap = new Map();
export const assessmentMap = (list: readonly NewsAssessment[]): AssessmentMap => new Map(list.map((a) => [a.itemId, a]));

// ---- marks

export const IMPORTANCE_LABELS: Record<NewsImportance, string> = { alert: "Alert", notable: "Notable", routine: "Routine", noise: "Noise" };

export const importanceTone = (importance: NewsImportance): StatusTone =>
  importance === "alert" ? "danger" : importance === "notable" ? "accent" : "muted";

/** The badge's tooltip: "Relevance 85: matches Node.js in your stack". */
export const badgeTitle = (a: Pick<NewsAssessment, "relevance" | "reason">): string =>
  a.reason ? `Relevance ${a.relevance}: ${a.reason}` : `Relevance ${a.relevance}`;

/** The text under a title: the agent's summary when there is one (the feed's own stays as `original`), else the feed's. */
export function rowText(item: Pick<NewsItemView, "summary">, a: Pick<NewsAssessment, "summary"> | undefined): { text: string; original: string | null } {
  if (a && a.summary !== "") return { text: a.summary, original: item.summary !== "" ? item.summary : null };
  return { text: item.summary, original: null };
}

// ---- order and "For you"

const RANK: Record<NewsImportance, number> = { alert: 1, notable: 2, routine: 3, noise: 4 };

/** An open incident or open maintenance: still going on, so no score may bury it. */
const isOngoing = (i: NewsItemView): boolean => i.state === "open" && (i.kind === "incident" || i.kind === "maintenance");

/**
 * Ongoing trouble, then alert, notable, routine, noise; inside each the given order stays. An item with no score yet
 * (new, or triage off or failing) ranks as notable, so it never sinks.
 */
export function byImportance(items: readonly NewsItemView[], scores: AssessmentMap): NewsItemView[] {
  const rank = (i: NewsItemView): number => (isOngoing(i) ? 0 : RANK[scores.get(i.id)?.importance ?? "notable"]);
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** The "For you" view of an already ordered list: noise left out (unless still going on), the rest by importance. */
export function forYou(items: readonly NewsItemView[], scores: AssessmentMap): { shown: NewsItemView[]; hiddenNoise: number } {
  const kept = items.filter((i) => isOngoing(i) || scores.get(i.id)?.importance !== "noise");
  return { shown: byImportance(kept, scores), hiddenNoise: items.length - kept.length };
}

export const noiseLabel = (n: number): string => (n > 0 ? `${plural(n, "item", "items")} hidden as noise` : "");

// ---- the agent's state

export const agentStatus = (s: { triageRunning: boolean; reportRunning: boolean }): string =>
  s.reportRunning ? "Writing the report…" : s.triageRunning ? "Scoring new items…" : "";

// ---- the report

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (n: number): string => String(n).padStart(2, "0");

/** "Tuesday 22 December" for a YYYY-MM-DD day (local; locale-independent). */
export function reportDayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? day : `${WEEKDAYS[date.getDay()]} ${d} ${MONTHS[m - 1]}`;
}

/** "Written by Fake (qwen) from 12 items at 07:02"; with no model, "From 12 items at 07:02". */
export function reportFooter(report: Pick<NewsReport, "model" | "itemCount" | "createdAt">): string {
  const at = new Date(report.createdAt);
  const from = `from ${plural(report.itemCount, "item", "items")} at ${two(at.getHours())}:${two(at.getMinutes())}`;
  return report.model === "" ? `F${from.slice(1)}` : `Written by ${report.model} ${from}`;
}

/** There was something to write about, but no model wrote it. */
export const isFallbackReport = (r: Pick<NewsReport, "model" | "itemCount">): boolean => r.model === "" && r.itemCount > 0;

/**
 * "Try again" scores again, then also writes the report when the report is what failed, or when today has none or
 * only the one written without a model.
 */
export const retryWritesReport = (
  failed: NewsAgentState["lastErrorRun"], report: Pick<NewsReport, "day" | "model" | "itemCount"> | null, now: number,
): boolean => failed === "report" || report === null || report.day !== localDayKey(now) || isFallbackReport(report);

/** Open when it is today's, unless the owner chose otherwise for this day. */
export function reportExpanded(day: string, choice: { day: string; open: boolean } | null, now: number): boolean {
  return choice?.day === day ? choice.open : day === localDayKey(now);
}

export const emptyReportText = (hour: number): string => `The first report is written after ${two(hour)}:00.`;

/** The section whose entries carry the danger tone. */
export const isUrgentSection = (title: string): boolean => title === REPORT_SECTIONS[0];

// ---- alerts: the dashboard and the sidebar badge

/** A story older than this no longer asks for attention. */
export const ALERT_DAYS = STRIP_DAYS;
const DAY_MS = 86_400_000;

/**
 * The alert items that count, newest first: the dashboard's rows and the Resources badge both use this. Recent,
 * alert-scored, not an open incident, and not from a source that already has an open-incident row.
 */
export function alertItems(items: readonly NewsItemView[], scores: AssessmentMap, now: number): NewsItemView[] {
  const covered = new Set(items.filter(isOpenIncident).map((i) => i.sourceId));
  return orderNews(items.filter((i) =>
    scores.get(i.id)?.importance === "alert" && !isOpenIncident(i) && !covered.has(i.sourceId)
    && now - i.publishedAt <= ALERT_DAYS * DAY_MS));
}

/** One row per alert item that counts, with today's report headline when it has one. */
export function aiNewsAttention(
  items: readonly NewsItemView[], scores: AssessmentMap, report: NewsReport | null, now: number,
): AttentionItem[] {
  const headlines = new Map<string, string>();
  if (report && report.day === localDayKey(now)) {
    for (const e of report.sections.flatMap((s) => s.entries)) if (e.itemId) headlines.set(e.itemId, e.headline);
  }
  return alertItems(items, scores, now).map((i) => ({
    kind: "news" as const, projectId: null, name: i.sourceName, tone: "accent" as const, detail: headlines.get(i.id) || i.title,
  }));
}
