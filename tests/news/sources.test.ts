import { describe, expect, it } from "vitest";
import {
  NEWS_LIMITS, NEWS_MESSAGES, healNewsSource, healNewsSourcePatch, healNewsUrl, newsSourcePatchProblem, presetFields,
  toNewsSourceView, type NewsPreset,
} from "../../shared/news/sources";
import { healSettingsPatch } from "../../shared/settings";

describe("healNewsUrl", () => {
  it("keeps a plain https address", () => expect(healNewsUrl("https://example.com/feed.xml")).toBe("https://example.com/feed.xml"));
  it("refuses http, credentials, another port and non-strings", () => {
    for (const x of ["http://example.com/", "https://a:b@example.com/", "https://example.com:8443/", "", 4, null]) expect(healNewsUrl(x)).toBeNull();
  });
});

describe("healNewsSource", () => {
  it("fills defaults", () => {
    expect(healNewsSource({ name: " Node ", url: "https://nodejs.org/en/feed/releases.xml" })).toEqual({
      name: "Node", kind: "rss", url: "https://nodejs.org/en/feed/releases.xml", preset: "", enabled: true, itemKind: "auto", api: "",
      itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "", lastError: null, lastFetchedAt: null,
    });
  });
  it("returns null without a name or a usable address", () => {
    expect(healNewsSource({ name: "", url: "https://example.com/" })).toBeNull();
    expect(healNewsSource({ name: "A", url: "ftp://example.com/" })).toBeNull();
    expect(healNewsSource("x")).toBeNull();
  });
  it("keeps the field map only for json and scrape, and an api only for the api kind", () => {
    const base = { name: "A", url: "https://example.com/", itemsAt: ".post", titleAt: "h2", api: "statuspage" };
    expect(healNewsSource({ ...base, kind: "scrape" })).toMatchObject({ itemsAt: ".post", titleAt: "h2", api: "" });
    expect(healNewsSource({ ...base, kind: "rss" })).toMatchObject({ itemsAt: "", titleAt: "", api: "" });
    expect(healNewsSource({ ...base, kind: "api", api: "nope" })).toMatchObject({ itemsAt: "", api: "statuspage" });
  });
  it("cuts text to its limits and heals the main-written fields", () => {
    const rec = healNewsSource({ name: "x".repeat(200), url: "https://example.com/", kind: "json", titleAt: "t".repeat(500), lastError: " Down ", lastFetchedAt: -1 });
    expect(rec?.name).toHaveLength(NEWS_LIMITS.name);
    expect(rec?.titleAt).toHaveLength(NEWS_LIMITS.at);
    expect(rec?.lastError).toBe("Down");
    expect(rec?.lastFetchedAt).toBeNull();
  });
});

describe("healNewsSourcePatch", () => {
  it("keeps valid keys and drops invalid values and unknown or main-written keys", () => {
    expect(healNewsSourcePatch({
      name: "A", url: "http://nope", kind: "smoke", enabled: false, itemKind: "release", api: "", titleAt: " h2 ",
      lastError: "x", lastFetchedAt: 4, extra: 1,
    })).toEqual({ name: "A", enabled: false, itemKind: "release", api: "", titleAt: "h2" });
  });
  it("is empty for a non-object", () => expect(healNewsSourcePatch(null)).toEqual({}));
});

describe("newsSourcePatchProblem", () => {
  const ok = { name: "A", url: "https://example.com/" };
  it("needs a name and an address for a new source", () => {
    expect(newsSourcePatchProblem({ url: ok.url }, "rss", true)).toBe(NEWS_MESSAGES.name);
    expect(newsSourcePatchProblem({ name: "A" }, "rss", true)).toBe(NEWS_MESSAGES.url);
    expect(newsSourcePatchProblem(ok, "rss", true)).toBeNull();
  });
  it("needs what the kind cannot work without", () => {
    expect(newsSourcePatchProblem(ok, "api", true)).toBe(NEWS_MESSAGES.api);
    expect(newsSourcePatchProblem(ok, "scrape", true)).toBe(NEWS_MESSAGES.itemsAt);
    expect(newsSourcePatchProblem(ok, "json", true)).toBe(NEWS_MESSAGES.titleAt);
    expect(newsSourcePatchProblem({ ...ok, itemsAt: "li" }, "scrape", true)).toBeNull();
  });
  it("flags only the keys an edit sent", () => {
    expect(newsSourcePatchProblem({ enabled: false }, "scrape", false)).toBeNull();
    expect(newsSourcePatchProblem({ url: "http://x" }, "rss", false)).toBe(NEWS_MESSAGES.url);
    expect(newsSourcePatchProblem({ itemsAt: "" }, "scrape", false)).toBe(NEWS_MESSAGES.itemsAt);
  });
});

describe("presets and views", () => {
  const preset: NewsPreset = {
    id: "x-status", group: "Status", about: "About", name: "X", kind: "api", url: "https://status.example.com/", itemKind: "auto",
    api: "statuspage", itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "",
  };
  it("a preset becomes fields that survive healing unchanged", () => {
    const fields = presetFields(preset);
    expect(fields.preset).toBe("x-status");
    expect(healNewsSource(fields)).toEqual(fields);
  });
  it("the view carries every field and the record's id and times", () => {
    const view = toNewsSourceView({ id: "a".repeat(16), createdAt: 1, updatedAt: 2, ...presetFields(preset) });
    expect(view).toEqual({ id: "a".repeat(16), createdAt: 1, updatedAt: 2, ...presetFields(preset) });
  });
});

describe("news settings", () => {
  it("keeps valid values and drops the rest", () => {
    expect(healSettingsPatch({ newsRefreshMinutes: 15, newsStrip: false })).toEqual({ newsRefreshMinutes: 15, newsStrip: false });
    expect(healSettingsPatch({ newsRefreshMinutes: 1441, newsStrip: "yes" })).toEqual({});
    expect(healSettingsPatch({ newsRefreshMinutes: 2.5 })).toEqual({});
    expect(healSettingsPatch({ newsRefreshMinutes: 1 })).toEqual({});
    expect(healSettingsPatch({ newsRefreshMinutes: 0 })).toEqual({ newsRefreshMinutes: 0 });
    expect(healSettingsPatch({ newsRefreshMinutes: 5 })).toEqual({ newsRefreshMinutes: 5 });
  });
});
