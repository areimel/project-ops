import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LOW_RELEVANCE, applyTriageRules, parseTriage, pickForTriage, triageBatches } from "../../electron/features/ai/modules/newsAgent/triageCore";
import { RELATED_MAX, clipArticle, pickRelated, researchSources, titleSimilarity } from "../../electron/features/ai/modules/newsAgent/researchCore";
import { REPORT_SECTIONS } from "../../shared/ai/newsAgent";
import { buildReport, emptyReport, fallbackReport, pickForReport, reportDue, sectionFor, type ReportSelection } from "../../electron/features/ai/modules/newsAgent/reportCore";
import { isTrackedSource, trackedNames } from "../../electron/features/ai/modules/newsAgent/ownerContext";
import { reportSchema, triageSchema } from "../../electron/features/ai/modules/newsAgent/schemas";
import {
  NEWS_AGENT_LIMITS, type NewsAssessment, type NewsImportance, type NewsReport,
} from "../../shared/ai/newsAgent";
import { localDayKey } from "../../shared/projects/record";
import type { NewsItemView } from "../../shared/news/items";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = new Date(2026, 11, 22, 9).getTime();
const TRACKED = ["GitHub", "Cloudflare"];

const item = (n: number, over: Partial<NewsItemView> = {}): NewsItemView => ({
  id: n.toString(16).padStart(16, "0"), sourceId: "a".repeat(16), sourceName: "Vite releases", title: `Item ${n}`,
  summary: `Text ${n}`, kind: "release", state: null, publishedAt: NOW - n * HOUR, hasLink: true, ...over,
});
const incident = (n: number, state: "open" | "resolved", over: Partial<NewsItemView> = {}): NewsItemView =>
  item(n, { kind: "incident", state, sourceName: "GitHub status", ...over });
const score = (i: NewsItemView, importance: NewsImportance, relevance = 80): NewsAssessment =>
  ({ itemId: i.id, relevance, importance, reason: "Uses vite", summary: `Scored ${i.title}`, assessedAt: NOW });
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
const ids = (list: readonly { id: string }[]): string[] => list.map((i) => i.id);
const verdict = (key: unknown, over: object = {}): object => ({ key, reason: "r", relevance: 80, importance: "notable", summary: "s", ...over });

describe("pickForTriage and triageBatches", () => {
  it("takes unassessed recent items, open ones first and at any age", () => {
    const old = incident(1, "open", { publishedAt: NOW - 60 * DAY });
    const items = [item(2), item(1), item(3), item(4, { publishedAt: NOW - 15 * DAY }), item(5, { publishedAt: NOW - 13 * DAY }), { ...old, id: "f".repeat(16) }];
    expect(ids(pickForTriage(items, new Set([item(2).id]), NOW))).toEqual(["f".repeat(16), item(1).id, item(3).id, item(5).id]);
  });

  it("caps a run and splits it into batches", () => {
    const picked = pickForTriage(range(130).map((n) => item(n)), new Set(), NOW);
    expect(picked).toHaveLength(NEWS_AGENT_LIMITS.triagePerRun);
    expect(triageBatches(picked).map((b) => b.length)).toEqual([20, 20, 20, 20, 20]);
    expect(triageBatches(picked.slice(0, 21)).map((b) => b.length)).toEqual([20, 1]);
    expect(triageBatches([])).toEqual([]);
  });
});

describe("parseTriage", () => {
  const batch = [item(1), item(2), item(3)];
  const parse = (raw: unknown): NewsAssessment[] => parseTriage(raw, batch, TRACKED, NOW);

  it("maps keys to ids", () => {
    expect(parse({ items: [verdict(2)] })).toEqual([
      { itemId: item(2).id, relevance: 80, importance: "notable", reason: "r", summary: "s", assessedAt: NOW },
    ]);
  });

  it("reads what small models send", () => {
    const keys = [verdict("1", { relevance: "85" }), verdict("[2]", { relevance: "70%", importance: " Notable" }), verdict("#3", { relevance: 0.4, importance: "ROUTINE" })];
    for (const raw of [keys, { items: keys }, { results: keys }]) {
      expect(parse(raw).map((a) => [a.itemId, a.relevance, a.importance])).toEqual([
        [item(1).id, 85, "notable"], [item(2).id, 70, "notable"], [item(3).id, 40, "routine"],
      ]);
    }
    expect(parse(verdict(1))).toHaveLength(1);
  });

  it("drops unknown keys, repeats and unusable verdicts, and clamps", () => {
    const out = parse([
      verdict(0), verdict(4), verdict("x"), null, "text", verdict(1, { relevance: 400 }), verdict(1, { relevance: 1 }),
      verdict(2, { importance: "urgent" }), verdict(3, { relevance: "high" }),
    ]);
    expect(out.map((a) => [a.itemId, a.relevance])).toEqual([[item(1).id, 100]]);
    for (const junk of [null, undefined, "x", {}, [], { items: {} }]) expect(parse(junk)).toEqual([]);
  });

  it("applies the rules", () => {
    const out = parseTriage([verdict(1, { importance: "noise" })], [incident(1, "open")], TRACKED, NOW);
    expect(out[0]!.importance).toBe("alert");
  });
});

describe("schemas", () => {
  it("accept messy replies and refuse useless ones", () => {
    expect(triageSchema.parse([verdict("1", { importance: "Alert" }), "junk"])).toEqual({ items: [{ key: 1, reason: "r", relevance: 80, importance: "alert", summary: "s" }] });
    for (const bad of [{}, [], "x", { items: [{ key: 1 }] }]) expect(triageSchema.safeParse(bad).success).toBe(false);
    expect(reportSchema.parse({ overview: "o", entries: [{ key: "2", headline: "h" }] }))
      .toEqual({ overview: "o", sections: [{ title: "", entries: [{ key: 2, headline: "h", summary: "" }] }] });
    for (const bad of [{}, "x", { overview: "o", sections: [{ title: "Releases", entries: [{ headline: "h" }] }] }]) expect(reportSchema.safeParse(bad).success).toBe(false);
  });

  it("advertise a plain object with every field required", () => {
    for (const [schema, name] of [[triageSchema, "items"], [reportSchema, "sections"]] as const) {
      const json = z.toJSONSchema(schema, { io: "input" }) as { type?: string; required?: string[]; properties?: Record<string, { items?: { required?: string[] } }> };
      expect(json.type).toBe("object");
      expect(json.required).toContain(name);
      expect(json.properties![name]!.items!.required!.length).toBeGreaterThan(1);
      expect(JSON.stringify(json)).not.toMatch(/minimum|maximum/);
    }
  });
});

describe("applyTriageRules", () => {
  const rule = (i: NewsItemView, importance: NewsImportance, relevance = 80): string =>
    applyTriageRules({ importance, relevance }, i, TRACKED).importance;

  it("makes an open incident on a tracked service an alert, unless its relevance is low", () => {
    expect(rule(incident(1, "open"), "routine")).toBe("alert");
    expect(rule(incident(1, "open"), "noise", LOW_RELEVANCE - 1)).toBe("notable");
    expect(rule(incident(1, "open", { kind: "maintenance" }), "routine")).toBe("routine");
  });

  it("never hides an open incident or maintenance", () => {
    expect(rule(incident(1, "open", { sourceName: "Render status" }), "noise", 5)).toBe("routine");
    expect(rule(incident(1, "open", { kind: "maintenance" }), "noise")).toBe("routine");
    expect(rule(incident(1, "resolved"), "noise")).toBe("noise");
  });

  it("never keeps a resolved incident or an unrelated item as an alert", () => {
    expect(rule(incident(1, "resolved"), "alert")).toBe("notable");
    expect(rule(item(1), "alert", LOW_RELEVANCE - 1)).toBe("notable");
    expect(rule(item(1), "alert", LOW_RELEVANCE)).toBe("alert");
  });

  it("clamps, keeps other fields and changes nothing the second time", () => {
    expect(applyTriageRules({ importance: "routine", relevance: 140.4, reason: "x" }, item(1), [])).toEqual({ importance: "routine", relevance: 100, reason: "x" });
    expect(applyTriageRules({ importance: "routine", relevance: NaN }, item(1), []).relevance).toBe(0);
    const once = applyTriageRules({ importance: "noise", relevance: 10 }, incident(1, "open"), TRACKED);
    expect(applyTriageRules(once, incident(1, "open"), TRACKED)).toEqual(once);
  });
});

describe("isTrackedSource", () => {
  it("matches whole names", () => {
    expect(isTrackedSource("GitHub status", ["github"])).toBe(true);
    expect(isTrackedSource("Cloudflare status", ["Cloudflare DNS"])).toBe(true);
    expect(isTrackedSource("GitHub Actions status", ["GitHub"])).toBe(true);
    expect(isTrackedSource("GitHub status", ["GitLab", "git", ""])).toBe(false);
    expect(isTrackedSource("Status", ["Status"])).toBe(false);
    expect(trackedNames({ services: ["GitHub", " "], hosting: ["github", "Netlify"] })).toEqual(["GitHub", "Netlify"]);
  });
});

describe("reportDue", () => {
  const at = (d: number, h: number, m = 0): number => new Date(2026, 11, d, h, m).getTime();
  it("waits for the hour and runs once a day", () => {
    expect(reportDue(at(22, 6, 59), 7, "2026-12-21")).toBe(false);
    expect(reportDue(at(22, 7), 7, "2026-12-21")).toBe(true);
    expect(reportDue(at(22, 7), 7, "2026-12-22")).toBe(false);
    expect(reportDue(at(22, 23, 59), 7, null)).toBe(true);
  });
  it("handles midnight and a clock set back", () => {
    expect(reportDue(at(23, 0), 0, "2026-12-22")).toBe(true);
    expect(reportDue(at(23, 0), 7, "2026-12-22")).toBe(false);
    expect(reportDue(at(22, 9), 7, "2026-12-23")).toBe(false);
  });
});

const meta = { day: localDayKey(NOW), now: NOW, model: "Homelab (qwen3)" };
const pick = (items: NewsItemView[], scores: NewsAssessment[], previous: NewsReport | null = null): ReportSelection =>
  pickForReport(items, scores, TRACKED, previous, NOW);

describe("pickForReport", () => {
  it("orders by importance, relevance and time, and counts noise without keeping it", () => {
    const [a, b, c, d, e] = [item(1), item(2), item(3), item(4), incident(5, "open")] as const;
    const out = pick([a, b, c, d, e], [score(a, "routine", 99), score(b, "notable", 60), score(c, "notable", 90), score(d, "noise")]);
    expect(ids(out.items.map((p) => p.item))).toEqual(ids([e, c, b, a]));
    expect(out.counts).toEqual({ alert: 1, notable: 2, routine: 1, noise: 1 });
  });

  it("looks back 36 hours, keeps what is open, and caps", () => {
    const open = incident(200, "open");
    expect(ids(pick([item(35), item(37), open], []).items.map((p) => p.item))).toEqual(ids([open, item(35)]));
    expect(pick(range(60).map((n) => item(n, { publishedAt: NOW - n })), []).items).toHaveLength(NEWS_AGENT_LIMITS.reportItems);
  });

  it("catches up since the previous report, without what it told", () => {
    const at = (daysAgo: number, entries: NewsItemView[], title: string = "Releases"): NewsReport => ({
      ...emptyReport({ day: localDayKey(NOW - daysAgo * DAY), now: NOW - daysAgo * DAY, model: "" }),
      sections: [{ title, entries: entries.map((i) => ({ itemId: i.id, headline: "", summary: "", sourceName: "", hasLink: true })) }],
    });
    const items = [item(2), item(60), item(200)];
    expect(ids(pick(items, [], at(3, [item(2)])).items.map((p) => p.item))).toEqual([item(60).id]);
    expect(ids(pick(items, [], at(30, [])).items.map((p) => p.item))).toEqual([item(2).id, item(60).id]);
    expect(ids(pick(items, [], at(0, [item(2)])).items.map((p) => p.item))).toEqual([item(2).id]);
    const over = incident(100, "resolved");
    expect(pick([over], [], at(1, [over], REPORT_SECTIONS[0])).items).toHaveLength(1);
    expect(pick([over], [], at(1, [over], "Incidents and maintenance")).items).toHaveLength(0);
  });
});

describe("buildReport", () => {
  const alert = incident(1, "open", { title: "Elevated errors" });
  const rel = item(2, { hasLink: false });
  const note = item(3, { kind: "announcement" });
  const picked = pick([alert, rel, note], [score(alert, "alert"), score(rel, "notable", 70), score(note, "notable", 60)]);
  const entry = (key: unknown, headline = `H${String(key)}`, summary = "S"): object => ({ key, headline, summary });

  it("maps, orders, merges and drops", () => {
    const out = buildReport({ overview: "**Lead** text [1].", sections: [
      { title: "releases", entries: [entry("2"), entry(2, "again"), entry(9)] },
      { title: "Weekly picks", entries: [entry(3)] },
      { title: "Needs attention", entries: [entry(1)] },
      { title: "Also noted", entries: [] },
    ] }, picked, meta);
    expect(out).toMatchObject({ day: meta.day, createdAt: NOW, model: meta.model, itemCount: 3, overview: "Lead text." });
    expect(out.sections.map((s) => [s.title, s.entries.map((e) => e.headline)])).toEqual([
      ["Needs attention", ["H1"]], ["Releases", ["H2"]], ["Announcements", ["H3"]],
    ]);
    expect(out.sections[1]!.entries[0]).toEqual({ itemId: rel.id, headline: "H2", summary: "S", sourceName: "Vite releases", hasLink: false });
  });

  it("keeps Needs attention to the alerts, all of them", () => {
    const out = buildReport({ overview: "o", sections: [{ title: "Needs attention", entries: [entry(2)] }] }, picked, meta);
    expect(out.sections.map((s) => [s.title, s.entries.map((e) => e.itemId)])).toEqual([
      ["Needs attention", [alert.id]], ["Releases", [rel.id]],
    ]);
    expect(out.sections[0]!.entries[0]).toMatchObject({ headline: "Elevated errors", summary: "Scored Elevated errors" });
  });

  it("cuts every text and fills empty ones", () => {
    const long = "word ".repeat(2_000);
    const many = pick(range(30).map((n) => item(n)), range(30).map((n) => score(item(n), "notable")));
    const out = buildReport({ overview: long, sections: [{ title: "Releases", entries: range(30).map((n) => entry(n, long, n === 1 ? "" : long)) }] }, many, meta);
    expect(out.overview.length).toBeLessThanOrEqual(NEWS_AGENT_LIMITS.overview);
    expect(out.sections[0]!.entries).toHaveLength(NEWS_AGENT_LIMITS.entries);
    for (const e of out.sections[0]!.entries) {
      expect(e.headline.length).toBeLessThanOrEqual(NEWS_AGENT_LIMITS.headline);
      expect(e.summary.length).toBeLessThanOrEqual(NEWS_AGENT_LIMITS.entrySummary);
    }
    expect(out.sections[0]!.entries[0]!.summary).toBe("Scored Item 1");
  });

  it("falls back on garbage", () => {
    for (const junk of [null, "x", {}, { overview: "o", sections: [{ title: "Releases", entries: [entry(99)] }] }]) {
      const out = buildReport(junk, picked, meta);
      expect(out.overview).toMatch(/^Written without a model: the model's answer could not be used\. 1 needs attention, 2 worth reading\. First: GitHub status, Elevated errors$/);
      expect(out.model).toBe("");
    }
  });
});

describe("fallbackReport and emptyReport", () => {
  it("groups by section with the triage summaries", () => {
    const list = [incident(1, "open"), incident(2, "resolved"), item(3), item(4, { kind: "announcement" }), item(5)];
    const kinds: NewsImportance[] = ["alert", "notable", "notable", "notable", "routine"];
    const picked = pick(list, list.map((i, n) => score(i, kinds[n]!)));
    const out = fallbackReport(picked, meta, "Could not reach homelab:8000.");
    expect(out.overview).toMatch(/^Written without a model: Could not reach homelab:8000\. 1 needs/);
    expect(out.sections.map((s) => s.title)).toEqual([...REPORT_SECTIONS]);
    expect(out.sections[0]!.entries[0]!.summary).toBe("Scored Item 1");
    expect(picked.items.map(sectionFor)).toHaveLength(5);
  });

  it("is honest about an empty day", () => {
    expect(emptyReport(meta)).toEqual({ day: meta.day, createdAt: NOW, overview: "Nothing to report from your news sources.", sections: [], model: "", itemCount: 0 });
    const noise = pick([item(1)], [score(item(1), "noise")]);
    expect(fallbackReport(noise, meta).overview).toBe("Nothing to report from your news sources. 1 item was left out as not relevant.");
  });
});

describe("research", () => {
  it("compares titles by their identifying words", () => {
    expect(titleSimilarity("Vite 9.1.0 released", "Vite v9.1.0")).toBe(1);
    expect(titleSimilarity("Elevated errors", "Resolved issue")).toBe(0);
    expect(titleSimilarity("Node.js 30 security release", "Astro 9 is out")).toBe(0);
  });

  it("picks related items, the closest first", () => {
    const main = item(1, { title: "Workers deploys failing in Europe" });
    const other = { sourceId: "b".repeat(16), sourceName: "Other" };
    const similar = item(2, { ...other, title: "Workers deploys failing: what happened" });
    const same = item(3, { title: "Dashboard login" });
    const stale = item(4, { title: "Dashboard login", publishedAt: NOW - 40 * DAY });
    const unrelated = item(5, { ...other, title: "Astro 9" });
    expect(ids(pickRelated(main, [main, same, unrelated, stale, similar]))).toEqual([similar.id, same.id]);
    expect(pickRelated(main, range(20).map((n) => item(n + 10)))).toHaveLength(RELATED_MAX);
  });

  it("cuts an article at a paragraph", () => {
    expect(clipArticle("a\r\n\r\n\r\n\r\nb ")).toEqual({ text: "a\n\nb", truncated: false });
    expect(clipArticle(`${"x".repeat(60)}\n\n${"y".repeat(60)}`, 100)).toEqual({ text: "x".repeat(60), truncated: true });
    expect(clipArticle(`${"x".repeat(60)}. ${"y".repeat(60)}`, 100).text).toBe(`${"x".repeat(60)}.`);
    expect(clipArticle("z".repeat(50_000)).text).toHaveLength(NEWS_AGENT_LIMITS.articleChars);
  });

  it("numbers the sources", () => {
    const related = [item(2, { hasLink: false })];
    expect(researchSources(item(1), related)).toEqual([
      { n: 1, title: "Item 1", itemId: item(1).id },
      { n: 2, title: "Item 1 (Vite releases feed)", itemId: item(1).id },
      { n: 3, title: "Item 2 (Vite releases feed)", itemId: null },
    ]);
    expect(researchSources(item(1, { hasLink: false }), related).map((s) => s.n)).toEqual([1, 2]);
  });
});
