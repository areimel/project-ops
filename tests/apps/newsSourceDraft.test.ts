import { describe, expect, it } from "vitest";
import type { NewsSourceView } from "../../shared/news/sources";
import { NEWS_MESSAGES } from "../../shared/news/sources";
import {
  draftErrors, draftOf, draftPatch, emptyDraft, fieldsFor, urlLabel, withKind,
} from "../../renderer/apps/resources/news/newsSourceDraft";

const view = (o: Partial<NewsSourceView> = {}): NewsSourceView => ({
  id: "1", createdAt: 1, updatedAt: 1, name: "Feed", kind: "rss", url: "https://a.example/feed.xml", preset: "p", enabled: true,
  itemKind: "auto", api: "", itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "", lastError: null, lastFetchedAt: null, ...o,
});

describe("drafts", () => {
  it("starts empty by kind", () => {
    expect(emptyDraft().kind).toBe("rss");
    expect(emptyDraft("api").api).toBe("statuspage");
    expect(emptyDraft("json").api).toBe("");
  });
  it("round-trips a source", () => {
    const s = view({ kind: "json", itemsAt: "a.b", titleAt: "t" });
    expect(draftOf(s)).toMatchObject({ name: "Feed", kind: "json", itemsAt: "a.b", titleAt: "t", enabled: true });
  });
  it("withKind keeps the common fields and clears the rest", () => {
    const d = { ...emptyDraft("scrape"), name: "N", url: "https://x.example/", itemsAt: "article", enabled: false, itemKind: "release" as const };
    expect(withKind(d, "api")).toEqual({ ...emptyDraft("api"), name: "N", url: "https://x.example/", enabled: false, itemKind: "release" });
  });
});

describe("fieldsFor and urlLabel", () => {
  it("lists the field map per kind", () => {
    expect(fieldsFor("rss")).toEqual([]);
    expect(fieldsFor("api")).toEqual([]);
    expect(fieldsFor("scrape").map((f) => f.label)).toEqual(["Item selector", "Title selector", "Link selector", "Date selector", "Summary selector"]);
    expect(fieldsFor("json").map((f) => f.label)).toEqual(["List path", "Title path", "Link path", "Date path", "Summary path"]);
    expect(fieldsFor("scrape").filter((f) => f.required).map((f) => f.key)).toEqual(["itemsAt"]);
    expect(fieldsFor("json").filter((f) => f.required).map((f) => f.key)).toEqual(["titleAt"]);
  });
  it("labels the address", () => {
    expect(urlLabel("api", "statuspage")).toBe("Status page address");
    expect(urlLabel("api", "")).toBe("Status page address");
    expect(urlLabel("api", "github-releases")).toBe("Repository address");
    expect(urlLabel("rss", "")).toBe("Feed address");
    expect(urlLabel("json", "")).toBe("JSON address");
    expect(urlLabel("scrape", "")).toBe("Page address");
  });
});

describe("draftErrors", () => {
  const ok = { ...emptyDraft("rss"), name: "A", url: "https://a.example/" };
  it("passes a good rss draft", () => expect(draftErrors(ok, true)).toEqual({}));
  it("needs a name and an https address", () => {
    expect(draftErrors({ ...ok, name: "  " }, true)).toEqual({ name: NEWS_MESSAGES.name });
    expect(draftErrors({ ...ok, url: "http://a.example/" }, true)).toEqual({ url: NEWS_MESSAGES.url });
    expect(draftErrors({ ...ok, url: "https://a.example:8080/" }, false)).toEqual({ url: NEWS_MESSAGES.url });
  });
  it("needs what the kind needs", () => {
    expect(draftErrors({ ...ok, kind: "api", api: "" }, true)).toEqual({ api: NEWS_MESSAGES.api });
    expect(draftErrors({ ...ok, kind: "api", api: "statuspage" }, true)).toEqual({});
    expect(draftErrors({ ...ok, kind: "scrape" }, true)).toEqual({ itemsAt: NEWS_MESSAGES.itemsAt });
    expect(draftErrors({ ...ok, kind: "scrape", itemsAt: "article" }, true)).toEqual({});
    expect(draftErrors({ ...ok, kind: "json" }, true)).toEqual({ titleAt: NEWS_MESSAGES.titleAt });
    expect(draftErrors({ ...ok, kind: "json", titleAt: "title" }, false)).toEqual({});
  });
});

describe("draftPatch", () => {
  it("sends every field and the kind on create, never the preset", () => {
    const p = draftPatch({ ...emptyDraft("api"), name: " N ", url: "https://s.example/" }, null);
    expect(p).toEqual({
      kind: "api", name: "N", url: "https://s.example/", enabled: true, itemKind: "auto", api: "statuspage",
      itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "",
    });
    expect(p).not.toHaveProperty("preset");
  });
  it("blanks the field map for kinds that do not use it", () => {
    const p = draftPatch({ ...emptyDraft("rss"), name: "N", url: "https://s.example/", itemsAt: "stale" }, null);
    expect(p.itemsAt).toBe("");
  });
  it("sends only changed keys on edit, without kind", () => {
    const s = view();
    expect(draftPatch(draftOf(s), s)).toEqual({});
    expect(draftPatch({ ...draftOf(s), name: " Feed " }, s)).toEqual({});
    expect(draftPatch({ ...draftOf(s), name: "New", enabled: false, itemKind: "release" }, s)).toEqual({ name: "New", enabled: false, itemKind: "release" });
    const j = view({ kind: "json", titleAt: "t" });
    expect(draftPatch({ ...draftOf(j), titleAt: "title", summaryAt: "s" }, j)).toEqual({ titleAt: "title", summaryAt: "s" });
    const a = view({ kind: "api", api: "statuspage" });
    expect(draftPatch({ ...draftOf(a), api: "github-releases" }, a)).toEqual({ api: "github-releases" });
  });
});
