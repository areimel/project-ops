import { describe, expect, it } from "vitest";
import { rssAdapter } from "../../electron/features/news/adapters/rss";
import { MAX_RAW_ITEMS, NewsParseError } from "../../electron/features/news/adapters/types";

const source = { kind: "rss" as const, url: "https://example.com/feed.xml", api: "" as const, itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "" };
const parse = (xml: string) => rssAdapter.parse([xml], source, 0);

describe("rss adapter", () => {
  it("asks for the source url", () => {
    const [r] = rssAdapter.requests(source);
    expect(r.url).toBe(source.url);
    expect(r.headers.Accept).toContain("application/rss+xml");
  });

  it("reads RSS 2.0 with CDATA, entities and a content:encoded fallback", () => {
    const items = parse(`<?xml version="1.0"?><rss version="2.0" xmlns:content="x"><channel><title>t</title>
      <item><title><![CDATA[Hello <b>world</b>]]></title><link>https://example.com/a</link><guid>g1</guid>
        <pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate><description>Fish &amp; chips</description></item>
      <item><title>Two</title><link>/two</link><content:encoded>Body</content:encoded></item></channel></rss>`);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ guid: "g1", title: "Hello <b>world</b>", url: "https://example.com/a", summary: "Fish & chips", publishedAt: Date.parse("2024-01-01T00:00:00Z"), kind: null, state: null });
    expect(items[1]).toMatchObject({ guid: "https://example.com/two", url: "https://example.com/two", summary: "Body", publishedAt: null });
  });

  it("handles a single item (an object, not an array)", () => {
    const items = parse(`<rss><channel><item><title>Only</title><link>https://example.com/o</link></item></channel></rss>`);
    expect(items.map((i) => i.title)).toEqual(["Only"]);
  });

  it("reads RSS 1.0 (RDF) with dc:date", () => {
    const items = parse(`<rdf:RDF xmlns:rdf="r" xmlns="n" xmlns:dc="d"><item><title>R</title><link>https://example.com/r</link><dc:date>2024-02-03T04:05:06Z</dc:date></item></rdf:RDF>`);
    expect(items[0]).toMatchObject({ title: "R", publishedAt: Date.parse("2024-02-03T04:05:06Z") });
  });

  it("reads Atom: typed title, several links, id, updated, content", () => {
    const items = parse(`<feed xmlns="http://www.w3.org/2005/Atom"><entry>
      <title type="html">Atom &lt;i&gt;one&lt;/i&gt;</title>
      <link rel="self" href="https://example.com/self"/><link rel="alternate" href="/alt"/>
      <id>tag:1</id><updated>2024-03-04T00:00:00Z</updated><content type="html">Hi</content></entry>
      <entry><title>Two</title><link href="https://example.com/2"/><published>2024-01-01T00:00:00Z</published><summary>S</summary></entry></feed>`);
    expect(items[0]).toMatchObject({ guid: "tag:1", title: "Atom <i>one</i>", url: "https://example.com/alt", summary: "Hi", publishedAt: Date.parse("2024-03-04T00:00:00Z") });
    expect(items[1]).toMatchObject({ guid: "https://example.com/2", url: "https://example.com/2", summary: "S" });
  });

  it("skips an entry without a title and survives odd ones", () => {
    const items = parse(`<rss><channel><item><link>https://example.com/x</link></item><item><title>Good</title><pubDate>nonsense</pubDate></item><item/></channel></rss>`);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Good", publishedAt: null, url: null, guid: "" });
  });

  it("drops non-http links", () => {
    const items = parse(`<rss><channel><item><title>J</title><link>javascript:alert(1)</link></item></channel></rss>`);
    expect(items[0].url).toBeNull();
  });

  it("caps the items", () => {
    const xml = `<rss><channel>${Array.from({ length: MAX_RAW_ITEMS + 20 }, (_, i) => `<item><title>t${i}</title></item>`).join("")}</channel></rss>`;
    expect(parse(xml)).toHaveLength(MAX_RAW_ITEMS);
  });

  it("cuts a huge field", () => {
    const items = parse(`<rss><channel><item><title>t</title><description>${"a".repeat(50000)}</description></item></channel></rss>`);
    expect(items[0].summary.length).toBeLessThanOrEqual(4000);
  });

  it.each(["<html><body>Hello</body></html>", "{\"a\":1}", "", "   ", "<rss></rss>"])("refuses %j as not a feed", (body) => {
    expect(() => parse(body)).toThrow(NewsParseError);
    expect(() => parse(body)).toThrow("This is not an RSS or Atom feed.");
  });

  it("does not expand a DOCTYPE entity bomb, and does not hang", () => {
    const defs = Array.from({ length: 9 }, (_, i) => `<!ENTITY l${i + 1} "&l${i};&l${i};&l${i};&l${i};&l${i};&l${i};&l${i};&l${i};&l${i};&l${i};">`).join("");
    const xml = `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY l0 "lol">${defs}]><rss><channel><item><title>&l9;</title></item></channel></rss>`;
    const t = Date.now();
    let items: ReturnType<typeof parse> = [];
    try { items = parse(xml); } catch (e) { expect(e).toBeInstanceOf(NewsParseError); }
    expect(Date.now() - t).toBeLessThan(2000);
    for (const i of items) expect(i.title.length).toBeLessThan(5000);
  });

  it("survives deep nesting", () => {
    const xml = `<rss><channel><item><title>x</title>${"<a>".repeat(5000)}${"</a>".repeat(5000)}</item></channel></rss>`;
    try { parse(xml); } catch (e) { expect(e).toBeInstanceOf(NewsParseError); }
  });
});
