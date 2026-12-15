import { describe, expect, it } from "vitest";
import {
  canRefreshNews, capRows, errorLine, kindLabel, markedAfterCount, newLabel, newsBody, NEWS_LIST_CAP, refreshLabel, shouldMarkSeen,
} from "../../renderer/apps/resources/news/newsSectionModel";
import { EMPTY_NEWS_FILTERS } from "../../renderer/apps/resources/news/newsModel";
import type { NewsSourceView } from "../../shared/news/sources";

const source = (o: Partial<NewsSourceView> = {}): NewsSourceView => ({
  id: "1", createdAt: 1, updatedAt: 1, name: "S", kind: "rss", url: "https://e.com/f", preset: "", enabled: true, itemKind: "auto", api: "",
  itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "", lastError: null, lastFetchedAt: null, ...o,
});

describe("kindLabel", () => {
  it("names the state of an incident or maintenance", () => {
    expect(kindLabel({ kind: "incident", state: "open" })).toBe("Incident, open");
    expect(kindLabel({ kind: "maintenance", state: "resolved" })).toBe("Maintenance, resolved");
    expect(kindLabel({ kind: "release", state: null })).toBe("Release");
  });
});

describe("capRows", () => {
  const rows = Array.from({ length: NEWS_LIST_CAP + 7 }, (_, i) => i);
  it("cuts at the cap and says how many are hidden", () => {
    const r = capRows(rows, false);
    expect(r.shown).toHaveLength(NEWS_LIST_CAP);
    expect(r.hidden).toBe(7);
  });
  it("shows everything on request or when short", () => {
    expect(capRows(rows, true).hidden).toBe(0);
    expect(capRows([1, 2], false)).toEqual({ shown: [1, 2], hidden: 0 });
  });
});

describe("errorLine", () => {
  it("counts enabled sources with an error", () => {
    expect(errorLine([source()])).toBe("");
    expect(errorLine([source({ lastError: "x" })])).toBe("1 source could not be read");
    expect(errorLine([source({ lastError: "x" }), source({ id: "2", lastError: "y" }), source({ id: "3", lastError: "z", enabled: false })]))
      .toBe("2 sources could not be read");
  });
});

describe("canRefreshNews", () => {
  it("needs an enabled source and no running refresh", () => {
    expect(canRefreshNews([], false)).toBe(false);
    expect(canRefreshNews([source({ enabled: false })], false)).toBe(false);
    expect(canRefreshNews([source()], true)).toBe(false);
    expect(canRefreshNews([source()], false)).toBe(true);
  });
});

describe("newsBody", () => {
  const f = EMPTY_NEWS_FILTERS;
  it("picks the body", () => {
    expect(newsBody([], 0, 0, f)).toBe("no-sources");
    expect(newsBody([source({ enabled: false })], 0, 0, f)).toBe("all-off");
    expect(newsBody([source()], 0, 0, f)).toBe("waiting");
    expect(newsBody([source()], 4, 0, { ...f, kind: "release" })).toBe("no-match");
    expect(newsBody([source()], 4, 4, f)).toBe("list");
  });
});

describe("small labels", () => {
  it("writes the refresh time and the new count", () => {
    expect(refreshLabel(null, 100)).toBe("Not refreshed yet");
    expect(refreshLabel(0, 5 * 60_000)).toBe("Last refresh 5 min ago");
    expect(newLabel(0)).toBe("");
    expect(newLabel(3)).toBe("3 new");
  });
  it("marks seen once, and only with new items", () => {
    expect(shouldMarkSeen(0, false)).toBe(false);
    expect(shouldMarkSeen(2, true)).toBe(false);
    expect(shouldMarkSeen(2, false)).toBe(true);
  });
});

describe("markedAfterCount", () => {
  it("forgets a mark once nothing is new, so a later batch can be marked", () => {
    expect(markedAfterCount(0, true)).toBe(false);
    expect(shouldMarkSeen(2, markedAfterCount(0, true))).toBe(true);
    expect(markedAfterCount(2, true)).toBe(true);
    expect(markedAfterCount(2, false)).toBe(false);
  });
});
