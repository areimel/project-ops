import { describe, expect, it } from "vitest";
import { at, jsonAdapter } from "../../electron/features/news/adapters/json";
import { MAX_RAW_ITEMS, NewsParseError } from "../../electron/features/news/adapters/types";

const base = { kind: "json" as const, url: "https://example.com/api/news", api: "" as const, itemsAt: "data.items", titleAt: "title", linkAt: "url", dateAt: "at", summaryAt: "body" };
const parse = (body: unknown, over: Partial<typeof base> = {}) => jsonAdapter.parse([typeof body === "string" ? body : JSON.stringify(body)], { ...base, ...over }, 0);

describe("at", () => {
  const o = { a: { b: [{ c: 5 }, "x"] }, n: null };
  it("reads dot paths and array indexes", () => {
    expect(at(o, "a.b.0.c")).toBe(5);
    expect(at(o, "a.b.1")).toBe("x");
    expect(at(o, "")).toBe(o);
  });
  it("returns undefined for missing, wrong-typed and too long paths", () => {
    expect(at(o, "a.x")).toBeUndefined();
    expect(at(o, "n.x")).toBeUndefined();
    expect(at(o, "a.b.q")).toBeUndefined();
    expect(at(o, "a.b.length")).toBeUndefined();
    expect(at(o, "a.b.c.d.e.f.g.h.i.j.k")).toBeUndefined();
  });
  it("refuses prototype keys", () => {
    expect(at({}, "__proto__")).toBeUndefined();
    expect(at({ a: 1 }, "constructor")).toBeUndefined();
    expect(at({}, "a.prototype")).toBeUndefined();
    expect(at(JSON.parse('{"__proto__":{"x":1}}'), "__proto__.x")).toBeUndefined();
    expect(at("abc", "length")).toBeUndefined();
  });
});

describe("json adapter", () => {
  it("asks for json", () => {
    expect(jsonAdapter.requests(base)[0].headers.Accept).toBe("application/json");
  });

  it("maps items, resolves links, reads epoch seconds and ms and strings", () => {
    const items = parse({ data: { items: [
      { id: 7, title: "A", url: "/a", at: 1700000000, body: "s" },
      { guid: "g", title: 42, url: "https://x.test/b", at: 1700000000000 },
      { title: "C", at: "2024-01-01T00:00:00Z" },
      { title: "D", at: "junk" },
    ] } });
    expect(items[0]).toMatchObject({ guid: "7", title: "A", url: "https://example.com/a", summary: "s", publishedAt: 1700000000000, kind: null, state: null });
    expect(items[1]).toMatchObject({ guid: "g", title: "42", publishedAt: 1700000000000 });
    expect(items[2]).toMatchObject({ guid: "", url: null, publishedAt: Date.parse("2024-01-01T00:00:00Z") });
    expect(items[3].publishedAt).toBeNull();
  });

  it("uses the link as guid when there is no id", () => {
    expect(parse([{ title: "A", url: "https://x.test/1" }], { itemsAt: "" })[0].guid).toBe("https://x.test/1");
  });

  it("skips entries with no usable title", () => {
    const items = parse({ data: { items: [null, 3, "s", { title: "" }, { title: {} }, { title: "ok" }] } });
    expect(items.map((i) => i.title)).toEqual(["ok"]);
  });

  it("treats empty optional paths as not available", () => {
    const items = parse([{ title: "A", url: "https://x.test/", at: 5, body: "b" }], { itemsAt: "", linkAt: "", dateAt: "", summaryAt: "" });
    expect(items[0]).toMatchObject({ url: null, publishedAt: null, summary: "" });
  });

  it("caps the items", () => {
    const rows = Array.from({ length: MAX_RAW_ITEMS + 10 }, (_, i) => ({ title: `t${i}` }));
    expect(parse(rows, { itemsAt: "" })).toHaveLength(MAX_RAW_ITEMS);
  });

  it("explains a body that is not JSON", () => {
    expect(() => parse("<html>")).toThrow("This address did not answer with JSON.");
    expect(() => parse("<html>")).toThrow(NewsParseError);
  });

  it("explains a path that leads nowhere", () => {
    expect(() => parse({ data: {} })).toThrow("No list was found at “data.items”.");
    expect(() => parse({ data: { items: {} } })).toThrow(NewsParseError);
    expect(() => parse({ a: 1 }, { itemsAt: "" })).toThrow("The answer is not a list.");
  });

  it("does not follow prototype keys in itemsAt", () => {
    expect(() => parse({}, { itemsAt: "__proto__" })).toThrow(NewsParseError);
  });
});
