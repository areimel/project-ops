import { describe, expect, it } from "vitest";
import { NewsParseError } from "../../electron/features/news/adapters/types";
import {
  classifyKind, cleanText, itemId, newsErrorText, toItemView, toItems, toTestItems,
} from "../../electron/features/news/newsCore";
import type { NewsItem, RawNewsItem } from "../../shared/news/items";
import { NEWS_LIMITS } from "../../shared/news/sources";

const NOW = Date.UTC(2026, 11, 14, 12);
const DAY = 86_400_000;
const raw = (o: Partial<RawNewsItem> = {}): RawNewsItem => ({
  guid: "g1", title: "Hello", url: "https://example.com/a", summary: "", publishedAt: NOW - DAY, kind: null, state: null, ...o,
});
const src = { id: "s1", itemKind: "auto" as const };
const stored = (o: Partial<NewsItem> = {}): NewsItem => ({
  id: itemId("s1", "g1"), sourceId: "s1", guid: "g1", title: "Old", url: null, summary: "", kind: "announcement",
  state: null, publishedAt: NOW - 2 * DAY, fetchedAt: NOW - 3 * DAY, ...o,
});

describe("cleanText", () => {
  it("strips tags and drops script and style with their content", () => {
    expect(cleanText("<p>Hi <b>there</b></p><script>alert(1)</script><style>a{}</style>x", 100)).toBe("Hi there x");
    expect(cleanText("a<br>b</li>c</div>d", 100)).toBe("a b c d");
    expect(cleanText("<SCRIPT type=x>bad</SCRIPT>ok", 100)).toBe("ok");
  });
  it("decodes entities once", () => {
    expect(cleanText("a &amp; b &lt;c&gt; &#65;&#x42; &hellip;&nbsp;z", 100)).toBe("a & b <c> AB ... z");
    expect(cleanText("&amp;lt;", 100)).toBe("&lt;");
    expect(cleanText("&bogus; &#0;", 100)).toBe("&bogus;");
  });
  it("drops control characters, collapses space, cuts", () => {
    expect(cleanText("a\u0000b \n\t c", 100)).toBe("ab c");
    expect(cleanText("abcdef", 3)).toBe("abc");
    expect(cleanText(null, 3)).toBe("");
  });
  it("is linear on hostile input", () => {
    for (const s of ["<".repeat(1_000_000), "<script ".repeat(100_000), "<a ".repeat(300_000), "&".repeat(1_000_000)]) {
      const t = Date.now();
      cleanText(s, 200);
      expect(Date.now() - t).toBeLessThan(1000);
    }
  });
});

describe("classifyKind", () => {
  it("applies the keyword rules", () => {
    expect(classifyKind("Major outage in EU", "")).toBe("incident");
    expect(classifyKind("Scheduled maintenance tonight", "")).toBe("maintenance");
    expect(classifyKind("Node v22.1 released", "")).toBe("release");
    expect(classifyKind("We joined a partner", "")).toBe("announcement");
  });
  it("matches whole words and tries the title first", () => {
    expect(classifyKind("Download the app", "")).toBe("announcement");
    expect(classifyKind("Plain news", "Service degraded")).toBe("incident");
    expect(classifyKind("Release notes", "outage")).toBe("release");
  });
});

describe("itemId", () => {
  it("is 16 hex and stable", () => {
    expect(itemId("a", "b")).toMatch(/^[0-9a-f]{16}$/);
    expect(itemId("a", "b")).toBe(itemId("a", "b"));
    expect(itemId("a", "b")).not.toBe(itemId("a", "c"));
    expect(itemId("a", "b")).not.toBe(itemId("ab", ""));
  });
});

describe("toItems", () => {
  it("cleans, skips empty titles, keeps only safe links", () => {
    const out = toItems([
      raw({ title: "<b>One</b> &amp; two" }), raw({ guid: "g2", title: " <i></i> " }),
      raw({ guid: "g3", title: "Three", url: "http://example.com/" }),
    ], src, [], NOW);
    expect(out.map((i) => i.title).sort()).toEqual(["One & two", "Three"]);
    expect(out.find((i) => i.title === "Three")!.url).toBeNull();
  });
  it("guid falls back to url, then title", () => {
    expect(toItems([raw({ guid: "" })], src, [], NOW)[0].guid).toBe("https://example.com/a");
    expect(toItems([raw({ guid: "", url: null })], src, [], NOW)[0].guid).toBe("Hello");
  });
  it("kind: source setting, then adapter, then keywords", () => {
    expect(toItems([raw({ title: "outage" })], { id: "s1", itemKind: "release" }, [], NOW)[0].kind).toBe("release");
    expect(toItems([raw({ title: "outage", kind: "maintenance" })], src, [], NOW)[0].kind).toBe("maintenance");
    expect(toItems([raw({ title: "outage" })], src, [], NOW)[0].kind).toBe("incident");
  });
  it("state: adapter incidents default open; keyword incidents get none; others null", () => {
    const one = (r: Partial<RawNewsItem>) => toItems([raw(r)], src, [], NOW)[0].state;
    expect(one({ kind: "incident" })).toBe("open");
    expect(one({ kind: "incident", state: "resolved" })).toBe("resolved");
    expect(one({ title: "outage today" })).toBeNull();
    expect(one({ kind: "maintenance", state: "open" })).toBe("open");
    expect(one({ kind: "release", state: "open" })).toBeNull();
  });
  it("merges with existing: fetchedAt kept, publishedAt rules, future clamped", () => {
    const prev = stored();
    const a = toItems([raw({ publishedAt: null })], src, [prev], NOW)[0];
    expect(a.fetchedAt).toBe(prev.fetchedAt);
    expect(a.publishedAt).toBe(prev.publishedAt);
    expect(toItems([raw({ publishedAt: null })], src, [], NOW)[0]).toMatchObject({ publishedAt: NOW, fetchedAt: NOW });
    expect(toItems([raw({ publishedAt: NOW - 5 })], src, [prev], NOW)[0].publishedAt).toBe(NOW - 5);
    expect(toItems([raw({ publishedAt: NOW + 3 * DAY })], src, [], NOW)[0].publishedAt).toBe(NOW);
    expect(toItems([raw({ publishedAt: Number.NaN })], src, [], NOW)[0].publishedAt).toBe(NOW);
  });
  it("keeps missing items; an open one missing becomes resolved", () => {
    const open = stored({ id: itemId("s1", "x"), guid: "x", kind: "incident", state: "open" });
    const plain = stored({ id: itemId("s1", "y"), guid: "y" });
    const out = toItems([raw()], src, [open, plain], NOW);
    expect(out.find((i) => i.guid === "x")!.state).toBe("resolved");
    expect(out.find((i) => i.guid === "y")).toBeDefined();
  });
  it("first duplicate wins", () => {
    const out = toItems([raw({ title: "First" }), raw({ title: "Second" })], src, [], NOW);
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe("First");
  });
  it("retention: drops old, never an open one, caps newest, sorted", () => {
    const old = stored({ id: itemId("s1", "old"), guid: "old", publishedAt: NOW - (NEWS_LIMITS.days + 1) * DAY });
    const oldOpen = stored({ id: itemId("s1", "oo"), guid: "oo", kind: "incident", state: "open", publishedAt: NOW - 200 * DAY });
    const many = Array.from({ length: NEWS_LIMITS.perSource + 20 }, (_, n) => raw({ guid: `n${n}`, title: `T${n}`, publishedAt: NOW - n * 1000 }));
    const out = toItems(many, src, [old, oldOpen], NOW);
    expect(out.find((i) => i.guid === "old")).toBeUndefined();
    expect(out.length).toBe(NEWS_LIMITS.perSource);
    for (let n = 1; n < out.length; n++) expect(out[n - 1].publishedAt).toBeGreaterThanOrEqual(out[n].publishedAt);
    // once missing it is resolved, and an old resolved item goes
    expect(toItems([raw()], src, [oldOpen], NOW).find((i) => i.guid === "oo")).toBeUndefined();
    const stillOpen = toItems([raw({ guid: "oo", kind: "incident", publishedAt: NOW - 200 * DAY })], src, [], NOW);
    expect(stillOpen[0].state).toBe("open");
  });
  it("ids are stable across runs", () => {
    const a = toItems([raw()], src, [], NOW)[0];
    const b = toItems([raw()], src, [a], NOW + DAY)[0];
    expect(b.id).toBe(a.id);
    expect(b.fetchedAt).toBe(a.fetchedAt);
  });
});

describe("toItemView and toTestItems", () => {
  it("the view has no address", () => {
    const v = toItemView({ ...stored(), url: "https://example.com/" }, "Src");
    expect(v).toMatchObject({ sourceName: "Src", hasLink: true });
    expect(JSON.stringify(v)).not.toContain("example.com");
    expect(toItemView(stored(), "Src").hasLink).toBe(false);
  });
  it("test items use the same rules, first few only", () => {
    const many = Array.from({ length: 9 }, (_, n) => raw({ guid: `n${n}`, title: n === 1 ? "" : `<b>T${n}</b>` }));
    const out = toTestItems(many, "auto", NOW);
    expect(out).toHaveLength(NEWS_LIMITS.test);
    expect(out[0]).toMatchObject({ title: "T0", kind: "announcement", state: null, hasLink: true });
    expect(toTestItems([raw({ title: "outage" })], "release", NOW)[0].kind).toBe("release");
  });
});

describe("newsErrorText", () => {
  it("maps errors to sentences", () => {
    const abort = new Error("x"); abort.name = "AbortError";
    expect(newsErrorText(abort)).toBe("The request timed out.");
    expect(newsErrorText(new NewsParseError("This is not an RSS or Atom feed."))).toBe("This is not an RSS or Atom feed.");
    class NewsFetchError extends Error {}
    expect(newsErrorText(new NewsFetchError("The server answered 404."))).toBe("The server answered 404.");
    expect(newsErrorText(new Error("boom"))).toBe("Could not read this source.");
    expect(newsErrorText("str")).toBe("Could not read this source.");
    expect(newsErrorText(new NewsParseError("x".repeat(500))).length).toBe(NEWS_LIMITS.error);
  });
});

describe("cleanText, found in review", () => {
  it("keeps text around a lone less-than sign", () => {
    expect(cleanText("a < b and c > d", 100)).toBe("a < b and c > d");
    expect(cleanText("p95 <200 ms, <b>good</b>", 100)).toBe("p95 <200 ms, good");
  });
  it("drops a script block when a character before it changes length in lower case", () => {
    expect(cleanText("İİİ <SCRIPT>evil()</SCRIPT>after", 100)).toBe("İİİ after");
  });
});
