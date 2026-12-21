import { describe, expect, it } from "vitest";
import type { NewsItem } from "../../shared/news/items";
import { buildFeed, canJoinRun, feedEdited, newsScheduleMinutes, refreshTargets, sameFeed, shouldRunNews, type FeedTarget } from "../../electron/features/news/newsRunCore";

const base: FeedTarget = { kind: "json", url: "https://a.example.org/x", api: "", itemsAt: "d", titleAt: "t", linkAt: "", dateAt: "", summaryAt: "" };
const item = (id: string, sourceId: string, publishedAt: number): NewsItem => ({
  id, sourceId, guid: id, title: id, url: null, summary: "", kind: "announcement", state: null, publishedAt, fetchedAt: 1,
});

describe("sameFeed and feedEdited", () => {
  it("compares kind, url, api and the field map", () => {
    expect(sameFeed(base, { ...base })).toBe(true);
    expect(sameFeed(base, { ...base, url: "https://b.example.org/" })).toBe(false);
    expect(sameFeed(base, { ...base, titleAt: "x" })).toBe(false);
    expect(sameFeed(base, { ...base, kind: "rss" })).toBe(false);
  });
  it("sees only a real change of address, api or field", () => {
    expect(feedEdited(base, { name: "New", enabled: false })).toBe(false);
    expect(feedEdited(base, { url: base.url, titleAt: "t" })).toBe(false);
    expect(feedEdited(base, { url: "https://b.example.org/" })).toBe(true);
    expect(feedEdited(base, { summaryAt: "s" })).toBe(true);
    expect(feedEdited(base, { api: "statuspage" })).toBe(true);
  });
});

describe("refreshTargets", () => {
  const list = [{ id: "a", enabled: true }, { id: "b", enabled: false }];
  it("null covers the enabled ones", () => expect(refreshTargets(list, null)).toEqual([list[0]]));
  it("an id covers that one even when disabled", () => expect(refreshTargets(list, "b")).toEqual([list[1]]));
  it("a missing id is null", () => expect(refreshTargets(list, "z")).toBeNull());
});

describe("shouldRunNews", () => {
  it("is off at 0 minutes or with nothing enabled", () => {
    expect(shouldRunNews(null, 0, 100, 2)).toBe(false);
    expect(shouldRunNews(null, 30, 100, 0)).toBe(false);
  });
  it("runs at once with no earlier run, then after the interval", () => {
    expect(shouldRunNews(null, 30, 100, 1)).toBe(true);
    expect(shouldRunNews(1000, 30, 1000 + 29 * 60_000, 1)).toBe(false);
    expect(shouldRunNews(1000, 30, 1000 + 30 * 60_000, 1)).toBe(true);
  });
});

describe("buildFeed", () => {
  const sources = [{ id: "s1", name: "One", enabled: true }, { id: "s2", name: "Two", enabled: false }];
  it("leaves out disabled and unknown sources, newest first, with the current name", () => {
    const feed = buildFeed([item("a", "s1", 1), item("b", "s2", 9), item("c", "s1", 5), item("d", "gone", 7)], sources, 42);
    expect(feed.items.map((i) => i.id)).toEqual(["c", "a"]);
    expect(feed.items[0].sourceName).toBe("One");
    expect(feed.seenAt).toBe(42);
  });
  it("caps at the limit after filtering", () => {
    const many = [item("x", "s2", 10), item("a", "s1", 3), item("b", "s1", 2), item("c", "s1", 1)];
    expect(buildFeed(many, sources, null, 2).items.map((i) => i.id)).toEqual(["a", "b"]);
  });
});

describe("canJoinRun", () => {
  it("joins only a run on the same feed", () => {
    expect(canJoinRun(undefined, base)).toBe(false);
    expect(canJoinRun(base, { ...base })).toBe(true);
    expect(canJoinRun(base, { ...base, url: "https://b.example.org/" })).toBe(false);
    expect(canJoinRun(base, { ...base, titleAt: "x" })).toBe(false);
  });
});

describe("newsScheduleMinutes", () => {
  it("is the setting while news and Resources are on", () => {
    expect(newsScheduleMinutes({ newsRefreshMinutes: 30, features: {} })).toBe(30);
  });
  it("is 0 while news is off", () => {
    expect(newsScheduleMinutes({ newsRefreshMinutes: 30, features: { news: false } })).toBe(0);
  });
  it("is 0 while Resources is off (the dependency)", () => {
    expect(newsScheduleMinutes({ newsRefreshMinutes: 30, features: { resources: false } })).toBe(0);
  });
  it("is 0 when the setting is off", () => {
    expect(newsScheduleMinutes({ newsRefreshMinutes: 0, features: {} })).toBe(0);
  });
  it("never starts a scheduled run while the feature is off", () => {
    expect(shouldRunNews(null, newsScheduleMinutes({ newsRefreshMinutes: 30, features: { news: false } }), 100, 1)).toBe(false);
  });
});
