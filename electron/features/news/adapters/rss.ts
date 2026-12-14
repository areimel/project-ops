// The rss adapter: RSS 2.0, RSS 1.0 (RDF) and Atom. Pure; the text is untrusted, so a bad entry is skipped.
import { XMLParser } from "fast-xml-parser";
import type { RawNewsItem } from "../../../../shared/news/items";
import { MAX_RAW_ITEMS, NEWS_USER_AGENT, NewsParseError, type NewsAdapter } from "./types";
import { cut, parseDate, resolveLink } from "./adapterUtil";

const NOT_A_FEED = "This is not an RSS or Atom feed.";
const ACCEPT = "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5";

// Entities: the five built in ones and numeric ones are read; a DOCTYPE may define a few small ones at most, so a
// "billion laughs" document cannot grow. Nesting is capped so a deep document cannot blow the stack.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  maxNestedTags: 40,
  // A DOCTYPE may define only a few small entities, so an expansion bomb cannot grow. The total counts the standard
  // ones too (&lt; and friends), and an Atom entry's escaped HTML has thousands, so that limit follows the 2 MB body cap.
  processEntities: { enabled: true, maxEntityCount: 5, maxEntitySize: 100, maxTotalExpansions: 500_000, maxExpandedLength: 4_000_000 },
});

type Node = Record<string, unknown>;
const isNode = (x: unknown): x is Node => typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): unknown[] => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);

/** The text of a node: a string, or the `#text` of an element with attributes (Atom `type="html"`). */
function text(x: unknown): string {
  if (isNode(x)) return text(x["#text"]);
  if (Array.isArray(x)) return text(x[0]);
  return cut(x);
}

/** Atom: the alternate link (or one with no rel), else the first with an href. */
function atomHref(link: unknown): string {
  const nodes = list(link).filter(isNode);
  const href = (n: Node): string => (typeof n["@_href"] === "string" ? n["@_href"] : "");
  const pick = nodes.find((n) => (n["@_rel"] === undefined || n["@_rel"] === "alternate") && href(n)) ?? nodes.find((n) => href(n));
  return pick ? href(pick) : "";
}

function rssLink(link: unknown): string {
  const first = list(link).map((l) => (isNode(l) ? (typeof l["@_href"] === "string" ? l["@_href"] : text(l)) : text(l))).find(Boolean);
  return first ?? "";
}

function toItem(e: unknown, atom: boolean, base: string): RawNewsItem | null {
  if (!isNode(e)) return null;
  const title = text(e.title);
  if (!title.trim()) return null;
  const href = atom ? atomHref(e.link) : rssLink(e.link);
  const url = resolveLink(href, base);
  const summary = atom ? text(e.summary) || text(e.content) : text(e.description) || text(e["content:encoded"]);
  const date = atom ? e.updated ?? e.published : e.pubDate ?? e["dc:date"] ?? e.date;
  const guid = (atom ? text(e.id) : text(e.guid)) || url || "";
  return { guid: cut(guid, 2048), title, url, summary: cut(summary), publishedAt: parseDate(text(date)), kind: null, state: null };
}

export const rssAdapter: NewsAdapter = {
  kind: "rss",
  requests: (source) => [{ url: source.url, headers: { Accept: ACCEPT, "User-Agent": NEWS_USER_AGENT } }],
  parse(bodies, source) {
    let doc: unknown;
    try {
      doc = parser.parse(bodies[0] ?? "");
    } catch {
      throw new NewsParseError(NOT_A_FEED);
    }
    if (!isNode(doc)) throw new NewsParseError(NOT_A_FEED);
    const rss = doc.rss;
    const rdf = doc["rdf:RDF"];
    const atom = doc.feed;
    let entries: unknown[];
    let isAtom = false;
    if (isNode(rss) && isNode(rss.channel)) entries = list(rss.channel.item);
    else if (isNode(rdf)) entries = list(rdf.item);
    else if (isNode(atom)) { entries = list(atom.entry); isAtom = true; }
    else throw new NewsParseError(NOT_A_FEED);
    const out: RawNewsItem[] = [];
    for (const e of entries) {
      if (out.length >= MAX_RAW_ITEMS) break;
      const item = toItem(e, isAtom, source.url);
      if (item) out.push(item);
    }
    return out;
  },
};
