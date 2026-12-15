import { describe, expect, it } from "vitest";
import type { NewsItemView } from "../../shared/news/items";
import type { NewsPreset, NewsSourceView } from "../../shared/news/sources";
import {
  EMPTY_NEWS_FILTERS, filterNews, isNew, isOpenIncident, kindIcon, kindOptions, kindTone, presetIcon, sourceIcon, moreCount, newCount, newsAttention,
  newsFiltersActive, openIncidentCount, orderNews, ownSources, presetRows, previewItems, relativeTime, sourceOptions,
  stripItems, stripLead,
} from "../../renderer/apps/resources/news/newsModel";

const NOW = Date.UTC(2026, 11, 14, 12, 0, 0);
const MIN = 60_000, H = 3_600_000, D = 86_400_000;

const item = (o: Partial<NewsItemView> & { id: string }): NewsItemView => ({
  sourceId: "s1", sourceName: "GitHub", title: "Title", summary: "", kind: "announcement", state: null,
  publishedAt: NOW - H, hasLink: true, ...o,
});
const source = (o: Partial<NewsSourceView> & { id: string }): NewsSourceView => ({
  createdAt: 1, updatedAt: 1, name: "Src", kind: "rss", url: "https://a.example/", preset: "", enabled: true, itemKind: "auto", api: "",
  itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "", lastError: null, lastFetchedAt: null, ...o,
});

describe("tone and order", () => {
  it("tones", () => {
    expect(kindTone({ kind: "incident", state: "open" })).toBe("danger");
    expect(kindTone({ kind: "incident", state: "resolved" })).toBe("muted");
    expect(kindTone({ kind: "maintenance", state: "open" })).toBe("accent");
    expect(kindTone({ kind: "maintenance", state: "resolved" })).toBe("muted");
    expect(kindTone({ kind: "release", state: null })).toBe("muted");
    expect(isOpenIncident({ kind: "incident", state: "open" })).toBe(true);
    expect(isOpenIncident({ kind: "maintenance", state: "open" })).toBe(false);
  });
  it("orders open incidents first, then newest, stable", () => {
    const a = item({ id: "a", publishedAt: 5 });
    const b = item({ id: "b", publishedAt: 9 });
    const c = item({ id: "c", publishedAt: 1, kind: "incident", state: "open" });
    const d = item({ id: "d", publishedAt: 3, kind: "incident", state: "open" });
    const e = item({ id: "e", publishedAt: 5 });
    const input = [a, b, c, d, e];
    expect(orderNews(input).map((i) => i.id)).toEqual(["d", "c", "b", "a", "e"]);
    expect(input[0]).toBe(a);
  });
  it("counts open incidents", () => {
    expect(openIncidentCount([item({ id: "a", kind: "incident", state: "open" }), item({ id: "b", kind: "incident", state: "resolved" })])).toBe(1);
  });
});

describe("filters and options", () => {
  const items = [item({ id: "a" }), item({ id: "b", kind: "release", sourceId: "s2" }), item({ id: "c", kind: "release" })];
  it("filters by kind and source", () => {
    expect(filterNews(items, EMPTY_NEWS_FILTERS)).toHaveLength(3);
    expect(filterNews(items, { kind: "release", sourceId: "all" }).map((i) => i.id)).toEqual(["b", "c"]);
    expect(filterNews(items, { kind: "all", sourceId: "s2" }).map((i) => i.id)).toEqual(["b"]);
    expect(filterNews(items, { kind: "release", sourceId: "s1" }).map((i) => i.id)).toEqual(["c"]);
    expect(newsFiltersActive(EMPTY_NEWS_FILTERS)).toBe(false);
    expect(newsFiltersActive({ kind: "release", sourceId: "all" })).toBe(true);
    expect(newsFiltersActive({ kind: "all", sourceId: "x" })).toBe(true);
  });
  it("builds options", () => {
    expect(sourceOptions([source({ id: "2", name: "b" }), source({ id: "1", name: "A" })]))
      .toEqual([{ value: "all", label: "All sources" }, { value: "1", label: "A" }, { value: "2", label: "b" }]);
    const k = kindOptions();
    expect(k[0]).toEqual({ value: "all", label: "All kinds" });
    expect(k.map((o) => o.value)).toEqual(["all", "incident", "maintenance", "release", "announcement"]);
    expect(k[1].label).toBe("Incident");
  });
});

describe("new items", () => {
  const items = [item({ id: "a", publishedAt: 10 }), item({ id: "b", publishedAt: 20 })];
  it("compares to seenAt", () => {
    expect(isNew(items[0], null)).toBe(true);
    expect(isNew(items[0], 10)).toBe(false);
    expect(isNew(items[1], 10)).toBe(true);
    expect(newCount(items, null)).toBe(2);
    expect(newCount(items, 10)).toBe(1);
    expect(newCount(items, 20)).toBe(0);
  });
});

describe("relativeTime", () => {
  it.each([
    [NOW - 10_000, "just now"], [NOW + 5 * MIN, "just now"], [NOW - 5 * MIN, "5 min ago"], [NOW - 59 * MIN, "59 min ago"],
    [NOW - 3 * H, "3 h ago"], [NOW - 30 * H, "yesterday"], [NOW - 4 * D, "4 days ago"],
  ])("%s", (t, text) => expect(relativeTime(t, NOW)).toBe(text));
  it("uses a short date after a week", () => {
    const t = new Date(2026, 10, 12, 9, 0).getTime();
    expect(relativeTime(t, new Date(2026, 11, 14).getTime())).toBe("12 Nov");
  });
});

describe("preview", () => {
  const items = Array.from({ length: 8 }, (_, n) => item({ id: `i${n}`, publishedAt: n }));
  it("caps after ordering", () => {
    expect(previewItems(items).map((i) => i.id)).toEqual(["i7", "i6", "i5", "i4", "i3"]);
    expect(previewItems(items, 2)).toHaveLength(2);
    expect(previewItems(items, -1)).toEqual([]);
    expect(moreCount(items)).toBe(3);
    expect(moreCount(items, 10)).toBe(0);
  });
});

describe("strip", () => {
  it("lists open incidents, then the last 7 days, shaped for the strip", () => {
    const items = [
      item({ id: "old", publishedAt: NOW - 8 * D }),
      item({ id: "oldInc", publishedAt: NOW - 20 * D, kind: "incident", state: "open", title: "Outage", sourceName: "Cloudflare" }),
      item({ id: "res", publishedAt: NOW - 2 * D, kind: "incident", state: "resolved", title: "GitHub: fixed" }),
      item({ id: "rel", publishedAt: NOW - 3 * H, kind: "release", title: "v2" }),
    ];
    const out = stripItems(items, NOW);
    expect(out.map((i) => i.id)).toEqual(["oldInc", "rel", "res"]);
    expect(out[0]).toEqual({ id: "oldInc", label: "Incident", text: "Cloudflare: Outage", meta: out[0].meta, tone: "danger" });
    expect(out[0].meta).toMatch(/^\d{1,2} [A-Z][a-z]{2}$/);
    expect(out[1].text).toBe("GitHub: v2");
    expect(out[1].meta).toBe("3 h ago");
    expect(out[2].text).toBe("GitHub: fixed");
    expect(out[2].tone).toBe("muted");
  });
  it("caps at 12", () => {
    const items = Array.from({ length: 20 }, (_, n) => item({ id: `i${n}`, publishedAt: NOW - n * MIN }));
    expect(stripItems(items, NOW)).toHaveLength(12);
  });
  it("leads with News or the incident count", () => {
    expect(stripLead([])).toEqual({ text: "News", icon: "rss" });
    const inc = (id: string) => item({ id, kind: "incident", state: "open" });
    expect(stripLead([inc("a")])).toEqual({ text: "Incident", tone: "danger", alert: true, icon: "siren" });
    expect(stripLead([inc("a"), inc("b")])).toEqual({ text: "2 incidents", tone: "danger", alert: true, icon: "siren" });
  });
});

describe("catalogue", () => {
  const preset = (id: string, group: NewsPreset["group"]): NewsPreset => ({
    id, group, name: id, kind: "rss", url: "https://x.example/", itemKind: "auto", api: "", itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "", about: "",
  });
  it("groups in catalogue order with source state", () => {
    const presets = [preset("a", "Status"), preset("b", "Releases"), preset("c", "Status")];
    const sources = [source({ id: "s", preset: "c", enabled: false, lastError: "Timed out." }), source({ id: "own" })];
    const groups = presetRows(presets, sources);
    expect(groups.map((g) => g.group)).toEqual(["Status", "Releases"]);
    expect(groups[0].rows.map((r) => r.preset.id)).toEqual(["a", "c"]);
    expect(groups[0].rows[0]).toMatchObject({ on: false, sourceId: null, enabled: false, lastError: null });
    expect(groups[0].rows[1]).toMatchObject({ on: true, sourceId: "s", enabled: false, lastError: "Timed out." });
  });
  it("lists own sources by name", () => {
    expect(ownSources([source({ id: "1", name: "b" }), source({ id: "2", preset: "p" }), source({ id: "3", name: "a" })]).map((s) => s.id)).toEqual(["3", "1"]);
  });
});

describe("newsAttention", () => {
  it("makes one danger row per source with an open incident", () => {
    const items = [
      item({ id: "a", sourceId: "s1", sourceName: "GitHub", kind: "incident", state: "open", title: "Older", publishedAt: 1 }),
      item({ id: "b", sourceId: "s1", sourceName: "GitHub", kind: "incident", state: "open", title: "Newer", publishedAt: 2 }),
      item({ id: "c", sourceId: "s2", sourceName: "Netlify", kind: "incident", state: "open", title: "Down", publishedAt: 3 }),
      item({ id: "d", sourceId: "s3", kind: "incident", state: "resolved" }),
      item({ id: "e", sourceId: "s4", kind: "release" }),
    ];
    expect(newsAttention(items)).toEqual([
      { kind: "news", projectId: null, name: "Netlify", detail: "Down", tone: "danger" },
      { kind: "news", projectId: null, name: "GitHub", detail: "Newer (+1 more)", tone: "danger" },
    ]);
    expect(newsAttention([])).toEqual([]);
  });
});

describe("news icons", () => {
  it("maps each kind to its mark", () => {
    expect(kindIcon("incident")).toBe("siren");
    expect(kindIcon("maintenance")).toBe("tools");
    expect(kindIcon("release")).toBe("package");
    expect(kindIcon("announcement")).toBe("megaphone");
  });
  it("maps presets to brand marks and others to null", () => {
    expect(presetIcon("github-status")).toBe("github");
    expect(presetIcon("cloudflare-status")).toBe("cloud");
    expect(presetIcon("netlify-status")).toBe("netlify");
    expect(presetIcon("netlify-changelog")).toBe("netlify");
    expect(presetIcon("vercel-status")).toBe("vercel");
    expect(presetIcon("npm-status")).toBe("npm");
    expect(presetIcon("pnpm-releases")).toBe("pnpm");
    expect(presetIcon("vite-releases")).toBeNull();
    expect(presetIcon("")).toBeNull();
  });
  it("falls back to the feed mark for sources without a logo", () => {
    expect(sourceIcon("")).toBe("rss");
    expect(sourceIcon("vite-releases")).toBe("rss");
    expect(sourceIcon("npm-status")).toBe("npm");
  });
});
