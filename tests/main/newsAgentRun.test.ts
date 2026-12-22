import { describe, expect, it } from "vitest";
import {
  currentAssessments, isContextOverflow, mayAutoReport, nextStreak, REPORT_RETRY_MS, singleFlight, stopsRun,
} from "../../electron/features/ai/modules/newsAgent/agentRunCore";
import { fakeReport, fakeTriage } from "../../electron/features/ai/modules/newsAgent/fakeAnswers";
import { buildOwnerContext, trackedNames } from "../../electron/features/ai/modules/newsAgent/ownerContext";
import { ownerContextInput, type ContextData } from "../../electron/features/ai/modules/newsAgent/ownerContextData";
import { buildReport, pickForReport } from "../../electron/features/ai/modules/newsAgent/reportCore";
import { reportSchema, triageSchema } from "../../electron/features/ai/modules/newsAgent/schemas";
import { parseTriage } from "../../electron/features/ai/modules/newsAgent/triageCore";
import { articleText } from "../../electron/features/news/newsArticle";
import type { NewsAssessment } from "../../shared/ai/newsAgent";
import type { NewsItemView } from "../../shared/news/items";

const NOW = new Date(2026, 11, 22, 9).getTime();
const item = (n: number, over: Partial<NewsItemView> = {}): NewsItemView => ({
  id: n.toString(16).padStart(16, "0"), sourceId: "a".repeat(16), sourceName: "GitHub status", title: `Item ${n}`,
  summary: `Text ${n}`, kind: "release", state: null, publishedAt: NOW - n * 1000, hasLink: true, ...over,
});

describe("ownerContextInput", () => {
  const project = (status: "active" | "paused" | "archived", over: object = {}) => ({
    status, stack: ["astro"], links: { repo: "https://github.com/acme-client/secret-site", site: null, docs: null },
    site: { client: "Acme Widgets Ltd", hosting: "Netlify", launchDate: null, services: ["Plausible"], notes: "Acme Widgets notes" },
    name: "secret-site", folder: "~/work/Acme/secret-site", category: "Acme Widgets", ...over,
  });
  const data: ContextData = {
    projects: [project("active"), project("paused"), project("archived", { stack: ["jquery"] })],
    services: [{ name: "Storage", provider: "custom" }, { name: "Edge", provider: "cloudflare" }],
    sources: [{ name: "Vite releases", enabled: true }, { name: "PHP releases", enabled: false }],
    interests: "security fixes",
  };

  it("gathers stack, hosting, services and enabled sources of live projects", () => {
    const input = ownerContextInput(data);
    expect(input.stack).toEqual(["astro", "astro"]);
    expect(input.hosting.slice(0, 3)).toEqual(["Netlify", "Plausible", "GitHub"]);
    expect(input.services).toEqual(["Storage", "Edge", "Cloudflare"]);
    expect(input.sources).toEqual(["Vite releases"]);
    expect(trackedNames(input)).toContain("GitHub");
  });

  it("never carries a project name, client, folder, note or category", () => {
    const text = buildOwnerContext(ownerContextInput(data));
    expect(text).not.toMatch(/secret-site|Acme|acme|~\/work|notes/);
  });
});

describe("run state", () => {
  it("joins a running run and starts a new one after it, or after a reset", async () => {
    const flight = singleFlight<number>();
    let starts = 0;
    let finish: (n: number) => void = () => {};
    const start = () => { starts++; return new Promise<number>((r) => { finish = r; }); };
    const a = flight.run(start);
    expect(flight.run(start)).toBe(a);
    expect(starts).toBe(1);
    finish(1);
    await a;
    await Promise.resolve();
    expect(flight.running()).toBe(false);
    const old = flight.run(start);
    const oldFinish = finish;
    flight.reset();
    const fresh = flight.run(start);
    expect(fresh).not.toBe(old);
    oldFinish(2);
    await old;
    await Promise.resolve();
    expect(flight.running()).toBe(true);   // the old run's end does not clear the new one
  });

  it("stops after two failed batches in a row", () => {
    expect(stopsRun(nextStreak(0, false))).toBe(false);
    expect(stopsRun(nextStreak(nextStreak(0, false), false))).toBe(true);
    expect(nextStreak(1, true)).toBe(0);
  });

  it("holds a failed scheduled report for an hour", () => {
    expect(mayAutoReport(NOW, null)).toBe(true);
    expect(mayAutoReport(NOW + 60_000, NOW)).toBe(false);
    expect(mayAutoReport(NOW + REPORT_RETRY_MS, NOW)).toBe(true);
    expect(mayAutoReport(NOW - 1, NOW)).toBe(true);
  });

  it("recognises a context overflow", () => {
    expect(isContextOverflow("The request to h failed: request exceeds the available context size")).toBe(true);
    expect(isContextOverflow("This model's maximum context length is 8192 tokens")).toBe(true);
    expect(isContextOverflow("The server refused the API key.")).toBe(false);
  });
});

describe("currentAssessments", () => {
  const verdict = (n: number): NewsAssessment => ({ itemId: item(n).id, relevance: 90, importance: "alert", reason: "", summary: "", assessedAt: NOW });

  it("keeps the listed items and steps a resolved incident down", () => {
    const items = [item(1, { kind: "incident", state: "resolved" })];
    expect(currentAssessments([verdict(1), verdict(2)], items, [])).toEqual([{ ...verdict(1), importance: "notable" }]);
  });
});

describe("fake answers", () => {
  const batch = [item(1, { kind: "incident", state: "open" }), item(2), item(3), item(4), item(5)];

  it("pass the schemas and the core, with the open incident an alert and a mix for the rest", () => {
    const verdicts = parseTriage(triageSchema.parse(fakeTriage(batch)), batch, ["GitHub"], NOW);
    expect(verdicts.map((v) => v.importance)).toEqual(["alert", "routine", "routine", "noise", "notable"]);
    const picked = pickForReport(batch, verdicts, ["GitHub"], null, NOW);
    const report = buildReport(reportSchema.parse(fakeReport(picked)), picked, { day: "2026-12-22", now: NOW, model: "Fake (fake)" });
    expect(report.model).toBe("Fake (fake)");
    expect(report.sections[0]?.title).toBe("Needs attention");
  });
});

describe("articleText", () => {
  const body = "A real sentence of the story. ".repeat(10);

  it("prefers the article, drops the chrome and keeps paragraphs", () => {
    const text = articleText(`<html><head><style>p{}</style><script>alert("x")</script></head><body>
      <nav>Menu</nav><article><header>Head</header><h1>Title</h1><p>${body}</p>
      <ul><li>one &amp; two</li></ul><aside>Ad</aside><form>Join</form><script>steal()</script></article>
      <footer>Legal</footer></body></html>`);
    expect(text.startsWith("Title\n\nA real sentence")).toBe(true);
    expect(text).toContain("\n\n- one & two");
    expect(text).not.toMatch(/Menu|Head\b|Ad\b|Join|steal|alert|Legal|</);
  });

  it("falls back to main, then to the body", () => {
    expect(articleText(`<article>Card</article><main><p>${body}</p></main>`)).toBe(body.trim());
    expect(articleText("<body><div>Short   page</div><div>two</div></body>")).toBe("Short page\n\ntwo");
    expect(articleText("")).toBe("");
  });
});
