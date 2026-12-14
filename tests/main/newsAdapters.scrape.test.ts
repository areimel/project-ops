import { describe, expect, it } from "vitest";
import { scrapeAdapter } from "../../electron/features/news/adapters/scrape";
import { MAX_RAW_ITEMS, NewsParseError } from "../../electron/features/news/adapters/types";
import type { NewsAdapterSource } from "../../electron/features/news/adapters/types";

const NOW = Date.UTC(2026, 11, 14);
const src = (o: Partial<NewsAdapterSource>): NewsAdapterSource =>
  ({ kind: "scrape", url: "https://example.com/news/", api: "", itemsAt: "li", titleAt: "", linkAt: "", dateAt: "", summaryAt: "", ...o });
const run = (html: string, o: Partial<NewsAdapterSource>) => scrapeAdapter.parse([html], src(o), NOW);

const page = `<ul>
  <li><a href="/a">First</a> <time datetime="2026-12-01T00:00:00Z">Dec 1</time><p class="s">Sum one</p></li>
  <li><a href="https://other.test/b">Second</a><time>2026-12-02</time></li>
  <li><span></span></li>
</ul>`;

describe("scrape", () => {
  it("makes one html request", () => {
    expect(scrapeAdapter.requests(src({}))).toEqual([{ url: "https://example.com/news/", headers: { Accept: "text/html" } }]);
  });

  it("uses defaults: own text, first link, first time", () => {
    const items = run(page, {});
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: "First Dec 1 Sum one", url: "https://example.com/a", publishedAt: Date.parse("2026-12-01T00:00:00Z"), kind: null, state: null, summary: "" });
    expect(items[0].guid).toBe("https://example.com/a");
    expect(items[1]).toMatchObject({ url: "https://other.test/b", publishedAt: Date.parse("2026-12-02") });
  });

  it("uses explicit selectors", () => {
    const items = run(page, { titleAt: "a", linkAt: "a", dateAt: "time", summaryAt: ".s" });
    expect(items[0]).toMatchObject({ title: "First", url: "https://example.com/a", summary: "Sum one" });
  });

  it("treats the item itself as the link when it is an a", () => {
    const items = run(`<a class="i" href="x/y">Hello</a>`, { itemsAt: "a.i" });
    expect(items[0]).toMatchObject({ title: "Hello", url: "https://example.com/news/x/y" });
  });

  it("falls back to the title as guid when there is no link", () => {
    const items = run(`<li>Plain item</li>`, {});
    expect(items[0]).toMatchObject({ guid: "Plain item", url: null, publishedAt: null });
  });

  it("rejects an invalid selector without crashing", () => {
    expect(() => run(page, { itemsAt: "<<" })).toThrow("“<<” is not a selector this app understands.");
    expect(() => run(page, { titleAt: "li:foo" })).toThrow(NewsParseError);
  });

  it("says when nothing matched", () => {
    expect(() => run(page, { itemsAt: "article" })).toThrow("Nothing on the page matched “article”.");
    expect(() => run(page, { itemsAt: "" })).toThrow(NewsParseError);
  });

  it("drops script and style content from item text", () => {
    const html = `<li><a href="/a">Head<script>track()</script><style>.x{}</style>line</a></li>`;
    expect(run(html, {})[0].title).toBe("Headline");
  });

  it("returns no markup", () => {
    const [it] = run(`<li><b>Bold</b> <i>text</i></li>`, {});
    expect(it.title).toBe("Bold text");
  });

  it("caps the number of items", () => {
    const many = Array.from({ length: MAX_RAW_ITEMS + 20 }, (_, i) => `<li>Item ${i}</li>`).join("");
    expect(run(many, {})).toHaveLength(MAX_RAW_ITEMS);
  });
});
