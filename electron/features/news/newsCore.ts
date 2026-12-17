// Pure step between an adapter's raw items and the store (no electron): clean text, classify, merge, retain.
// Tested in tests/main/newsCore.test.ts.
import { createHash } from "node:crypto";
import { line, text } from "../../../shared/collections/heal";
import type { NewsItem, NewsItemState, NewsItemView, NewsTestItem, RawNewsItem } from "../../../shared/news/items";
import { NEWS_LIMITS, type NewsItemKind, type NewsSourceItemKind } from "../../../shared/news/sources";
import { healLink } from "../../../shared/projects/record";
import { NewsParseError } from "./adapters/types";

const DAY_MS = 86_400_000;

// First matching row wins, so an incident outranks a release. Whole words, case-insensitive; the title is tried first.
const KIND_RULES: ReadonlyArray<readonly [NewsItemKind, RegExp]> = [
  ["incident", /\b(?:outage|incident|degraded|disruption|down|unavailable|elevated error|investigating)\b/i],
  ["maintenance", /\b(?:maintenance|scheduled|planned)\b/i],
  ["release", /\b(?:release|released|version|v\d+\.\d+|changelog|now available|lts|security release)\b/i],
];

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", hellip: "...", mdash: "-", ndash: "-",
  rsquo: "'", lsquo: "'", rdquo: "\"", ldquo: "\"", copy: "(c)", reg: "(R)", trade: "TM",
};

// Linear scans, no backtracking: each pass walks the string once.
function dropBlocks(s: string, tag: string): string {
  const open = `<${tag}`, close = `</${tag}`;
  let out = "", i = 0;
  const lower = s.replace(/[A-Z]/g, (c) => c.toLowerCase());   // ASCII only, so the indices still fit `s`
  for (;;) {
    const a = lower.indexOf(open, i);
    if (a < 0) return out + s.slice(i);
    const next = lower.charAt(a + open.length);
    if (next !== ">" && next !== " " && next !== "/" && next !== "\t" && next !== "\n" && next !== "\r") {
      out += s.slice(i, a + open.length); i = a + open.length; continue;
    }
    out += s.slice(i, a);
    const b = lower.indexOf(close, a);
    if (b < 0) return out;
    const gt = s.indexOf(">", b);
    if (gt < 0) return out;
    i = gt + 1;
  }
}

const BREAKS = new Set(["br", "/p", "/li", "/div", "p", "li", "div"]);

function stripTags(s: string, brk = " "): string {
  let out = "", i = 0;
  while (i < s.length) {
    const a = s.indexOf("<", i);
    if (a < 0) return out + s.slice(i);
    out += s.slice(i, a);
    if (!/[a-zA-Z/!?]/.test(s.charAt(a + 1))) { out += "<"; i = a + 1; continue; }   // "a < b" is text, not a tag
    const gt = s.indexOf(">", a);
    if (gt < 0) return out;   // an unclosed tag swallows the rest
    const m = /^\/?[a-z0-9]+/i.exec(s.slice(a + 1, Math.min(gt, a + 40)).trimStart());
    out += m && BREAKS.has(m[0].toLowerCase()) ? brk : "";
    i = gt + 1;
  }
  return out;
}

function decodeEntities(s: string): string {
  return s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]{2,8}));/g, (m, dec, hex, name) => {
    if (name !== undefined) return ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? m;
    const cp = dec !== undefined ? Number(dec) : parseInt(hex, 16);
    if (!(cp > 0) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return " ";
    return String.fromCodePoint(cp);
  });
}

/** Plain text from possibly-HTML input, cut to `max`. Entities are decoded once. */
export function cleanText(x: unknown, max: number): string {
  if (typeof x !== "string") return "";
  const bounded = x.length > 200_000 ? x.slice(0, 200_000) : x;
  return line(decodeEntities(stripTags(dropBlocks(dropBlocks(bounded, "script"), "style"))), max);
}

/**
 * Like cleanText, but one line per paragraph or list item (release notes): a list item starts with "- ", spaces
 * inside a line are collapsed and empty lines are dropped.
 */
export function cleanLines(x: unknown, max: number): string {
  if (typeof x !== "string") return "";
  const bounded = (x.length > 200_000 ? x.slice(0, 200_000) : x).replace(/<li\b[^>]{0,200}>/gi, "\n- ");
  const plain = decodeEntities(stripTags(dropBlocks(dropBlocks(bounded, "script"), "style"), "\n"));
  const lines = plain.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim());
  return text(lines.filter((l) => l !== "" && l !== "-").join("\n"), max);
}

export function classifyKind(title: string, summary: string): NewsItemKind {
  for (const text of [title, summary]) {
    for (const [kind, re] of KIND_RULES) if (re.test(text)) return kind;
  }
  return "announcement";
}

export function itemId(sourceId: string, guid: string): string {
  return createHash("sha256").update(`${sourceId}\n${guid}`).digest("hex").slice(0, 16);
}

interface Cleaned { guid: string; title: string; url: string | null; summary: string; kind: NewsItemKind; state: NewsItemState }

/** One raw item cleaned, classified and given its state; null when it has no title. */
function clean(r: RawNewsItem, itemKind: NewsSourceItemKind): Cleaned | null {
  const title = cleanText(r.title, NEWS_LIMITS.title);
  if (title === "") return null;
  const summary = cleanText(r.summary, NEWS_LIMITS.summary);
  const url = healLink(r.url);
  const guid = line(r.guid || url || title, NEWS_LIMITS.guid);
  const fixed = itemKind !== "auto";
  const kind: NewsItemKind = fixed ? itemKind : r.kind ?? classifyKind(title, summary);
  let state: NewsItemState = null;
  if (kind === "incident" || kind === "maintenance") {
    // Only an adapter that gave the kind itself says when an incident is over; a keyword guess never gets "open".
    state = r.state ?? (kind === "incident" && !fixed && r.kind === "incident" ? "open" : null);
  }
  return { guid, title, url, summary, kind, state };
}

/** The source's new stored list: cleaned, merged with what was stored, retained, newest first. */
export function toItems(
  raw: readonly RawNewsItem[],
  source: { id: string; itemKind: NewsSourceItemKind },
  existing: readonly NewsItem[],
  now: number,
): NewsItem[] {
  const old = new Map(existing.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const r of raw) {
    const c = clean(r, source.itemKind);
    if (!c) continue;
    const id = itemId(source.id, c.guid);
    if (seen.has(id)) continue;
    seen.add(id);
    const prev = old.get(id);
    let publishedAt = typeof r.publishedAt === "number" && Number.isFinite(r.publishedAt) ? r.publishedAt : prev?.publishedAt ?? now;
    if (publishedAt > now + DAY_MS) publishedAt = now;
    out.push({ id, sourceId: source.id, guid: c.guid, title: c.title, url: c.url, summary: c.summary, kind: c.kind, state: c.state, publishedAt, fetchedAt: prev?.fetchedAt ?? now });
  }
  for (const e of existing) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e.state === "open" ? { ...e, state: "resolved" } : e);
  }
  const cutoff = now - NEWS_LIMITS.days * DAY_MS;
  return out
    .filter((i) => i.state === "open" || i.publishedAt >= cutoff)
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, NEWS_LIMITS.perSource);
}

export function toItemView(item: NewsItem, sourceName: string): NewsItemView {
  return {
    id: item.id, sourceId: item.sourceId, sourceName, title: item.title, summary: item.summary,
    kind: item.kind, state: item.state, publishedAt: item.publishedAt, hasLink: item.url !== null,
  };
}

/** The first few raw items as a test run shows them, through the same rules as `toItems`. */
export function toTestItems(raw: readonly RawNewsItem[], itemKind: NewsSourceItemKind, now: number): NewsTestItem[] {
  const out: NewsTestItem[] = [];
  for (const r of raw) {
    if (out.length >= NEWS_LIMITS.test) break;
    const c = clean(r, itemKind);
    if (!c) continue;
    const at = typeof r.publishedAt === "number" && Number.isFinite(r.publishedAt) ? Math.min(r.publishedAt, now) : null;
    out.push({ title: c.title, kind: c.kind, state: c.state, publishedAt: at, hasLink: c.url !== null });
  }
  return out;
}

/** An owner-readable sentence for anything thrown in a refresh. */
export function newsErrorText(e: unknown): string {
  let text = "Could not read this source.";
  if (e instanceof Error) {
    if (e.name === "AbortError") text = "The request timed out.";
    else if (e instanceof NewsParseError || e.constructor.name === "NewsFetchError") text = e.message;
  }
  return line(text, NEWS_LIMITS.error) || "Could not read this source.";
}
