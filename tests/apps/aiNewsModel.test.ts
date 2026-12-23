import { describe, expect, it } from "vitest";
import type { NewsAssessment, NewsImportance, NewsReport } from "../../shared/ai/newsAgent";
import type { NewsItemView } from "../../shared/news/items";
import {
  agentStatus, aiNewsAttention, alertItems, assessmentMap, badgeTitle, byImportance, emptyReportText, forYou,
  importanceTone, isFallbackReport, noiseLabel, reportDayLabel, reportExpanded, reportFooter, retryWritesReport, rowText,
} from "../../renderer/apps/resources/news/aiNewsModel";
import { navBadges } from "../../renderer/shell/navBadges";

const NOW = new Date(2026, 11, 22, 12, 0).getTime();
const DAY = 86_400_000;

const item = (id: string, over: Partial<NewsItemView> = {}): NewsItemView => ({
  id, sourceId: `s-${id}`, sourceName: `Source ${id}`, title: `Title ${id}`, summary: `Feed ${id}`,
  kind: "release", state: null, publishedAt: NOW - DAY, hasLink: true, ...over,
});
const score = (itemId: string, importance: NewsImportance, over: Partial<NewsAssessment> = {}): NewsAssessment => ({
  itemId, importance, relevance: 80, reason: "uses it", summary: `Agent ${itemId}`, assessedAt: NOW, ...over,
});
const report = (over: Partial<NewsReport> = {}): NewsReport => ({
  day: "2026-12-22", createdAt: new Date(2026, 11, 22, 7, 2).getTime(), overview: "", model: "Fake (m)", itemCount: 2,
  sections: [{ title: "Needs attention", entries: [{ itemId: "a", headline: "Headline a", summary: "", sourceName: "Source a", hasLink: true }] }],
  ...over,
});

describe("marks and row text", () => {
  it("tones by importance", () => {
    expect((["alert", "notable", "routine", "noise"] as const).map(importanceTone)).toEqual(["danger", "accent", "muted", "muted"]);
  });
  it("puts the score and the reason in the tooltip", () => {
    expect(badgeTitle({ relevance: 85, reason: "matches Node.js" })).toBe("Relevance 85: matches Node.js");
    expect(badgeTitle({ relevance: 5, reason: "" })).toBe("Relevance 5");
  });
  it("prefers the agent's summary and keeps the feed's", () => {
    expect(rowText(item("a"), score("a", "alert"))).toEqual({ text: "Agent a", original: "Feed a" });
    expect(rowText(item("a"), score("a", "alert", { summary: "" }))).toEqual({ text: "Feed a", original: null });
    expect(rowText(item("a"), undefined)).toEqual({ text: "Feed a", original: null });
  });
});

describe("For you", () => {
  const items = [item("u"), item("r"), item("x"), item("n"), item("a"), item("a2")];
  const scores = assessmentMap([score("r", "routine"), score("x", "noise"), score("n", "notable"), score("a", "alert"), score("a2", "alert")]);
  it("orders alert, then notable and unscored together, then routine, keeping the given order inside each", () => {
    const view = forYou(items, scores);
    expect(view.shown.map((i) => i.id)).toEqual(["a", "a2", "u", "n", "r"]);
    expect(view.hiddenNoise).toBe(1);
  });
  it("puts noise last when nothing is hidden, and leaves an unscored list alone", () => {
    expect(byImportance(items, scores).at(-1)?.id).toBe("x");
    expect(byImportance(items, new Map()).map((i) => i.id)).toEqual(items.map((i) => i.id));
  });
  it("puts open incidents and open maintenance first whatever their score, and never hides them", () => {
    const open = [
      item("a"), item("inc", { kind: "incident", state: "open" }), item("mnt", { kind: "maintenance", state: "open" }),
      item("done", { kind: "incident", state: "resolved" }),
    ];
    const marks = assessmentMap([score("a", "alert"), score("inc", "noise"), score("done", "routine")]);
    expect(forYou(open, marks)).toMatchObject({ hiddenNoise: 0 });
    expect(forYou(open, marks).shown.map((i) => i.id)).toEqual(["inc", "mnt", "a", "done"]);
  });
  it("words the hidden count", () => {
    expect(noiseLabel(0)).toBe("");
    expect(noiseLabel(1)).toBe("1 item hidden as noise");
  });
});

describe("report", () => {
  it("labels the day", () => {
    expect(reportDayLabel("2026-12-22")).toBe("Tuesday 22 December");
  });
  it("names the model only when there was one", () => {
    expect(reportFooter(report())).toBe("Written by Fake (m) from 2 items at 07:02");
    expect(reportFooter(report({ model: "", itemCount: 1 }))).toBe("From 1 item at 07:02");
  });
  it("knows a fallback from an empty day", () => {
    expect(isFallbackReport(report({ model: "" }))).toBe(true);
    expect(isFallbackReport(report({ model: "", itemCount: 0 }))).toBe(false);
    expect(isFallbackReport(report())).toBe(false);
  });
  it("is open for today and closed for an older day, unless chosen", () => {
    expect(reportExpanded("2026-12-22", null, NOW)).toBe(true);
    expect(reportExpanded("2026-12-21", null, NOW)).toBe(false);
    expect(reportExpanded("2026-12-21", { day: "2026-12-21", open: true }, NOW)).toBe(true);
    expect(reportExpanded("2026-12-22", { day: "2026-12-21", open: false }, NOW)).toBe(true);
  });
  it("retries the report too unless today has one a model wrote", () => {
    expect(retryWritesReport("triage", null, NOW)).toBe(true);
    expect(retryWritesReport("triage", report({ day: "2026-12-21" }), NOW)).toBe(true);
    expect(retryWritesReport("triage", report({ model: "" }), NOW)).toBe(true);
    expect(retryWritesReport("triage", report(), NOW)).toBe(false);
    expect(retryWritesReport("report", report(), NOW)).toBe(true);
  });
  it("says when the first one comes", () => {
    expect(emptyReportText(7)).toBe("The first report is written after 07:00.");
  });
  it("words the running state", () => {
    expect(agentStatus({ triageRunning: true, reportRunning: false })).toBe("Scoring new items…");
    expect(agentStatus({ triageRunning: true, reportRunning: true })).toBe("Writing the report…");
    expect(agentStatus({ triageRunning: false, reportRunning: false })).toBe("");
  });
});

describe("alerts", () => {
  const items = [
    item("a"), item("b", { publishedAt: NOW - 2 * DAY }), item("old", { publishedAt: NOW - 8 * DAY }),
    item("inc", { kind: "incident", state: "open", sourceId: "gh" }), item("same", { sourceId: "gh" }), item("n"),
  ];
  const scores = assessmentMap(["a", "b", "old", "inc", "same"].map((id) => score(id, "alert")).concat(score("n", "notable")));
  it("takes recent alerts that are neither open incidents nor from a source with one", () => {
    expect(alertItems(items, scores, NOW).map((i) => i.id)).toEqual(["a", "b"]);
  });
  it("gives the badge the same count as the rows, seven days and no older", () => {
    const edge = [...items, item("week", { publishedAt: NOW - 7 * DAY }), item("past", { publishedAt: NOW - 7 * DAY - 1 })];
    const marks = assessmentMap([...scores.values(), score("week", "alert"), score("past", "alert")]);
    const rows = aiNewsAttention(edge, marks, null, NOW);
    const badge = navBadges({
      attention: [], projects: [], tasks: { open: 0, overdue: 0, dueToday: 0 }, services: [], news: [],
      alerts: alertItems(edge, marks, NOW).length,
    }).resources;
    expect(rows.map((r) => r.name)).toEqual(["Source a", "Source b", "Source week"]);
    expect(badge?.count).toBe(rows.length);
  });
  it("leaves out a source that has an incident row, and uses today's headline", () => {
    expect(aiNewsAttention(items, scores, report(), NOW)).toEqual([
      { kind: "news", projectId: null, name: "Source a", tone: "accent", detail: "Headline a" },
      { kind: "news", projectId: null, name: "Source b", tone: "accent", detail: "Title b" },
    ]);
    expect(aiNewsAttention(items, scores, report({ day: "2026-12-21" }), NOW)[0].detail).toBe("Title a");
  });
  it("adds alerts to the Resources badge", () => {
    const base = { attention: [], projects: [], tasks: { open: 0, overdue: 0, dueToday: 0 }, services: [] };
    expect(navBadges({ ...base, news: [], alerts: 2 }).resources).toEqual({ count: 2, tone: "accent", title: "2 news alerts" });
    expect(navBadges({ ...base, news: [items[3]], alerts: 1 }).resources).toEqual({ count: 2, tone: "danger", title: "1 incident, 1 news alert" });
  });
});
