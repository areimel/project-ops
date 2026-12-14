// The json adapter: any JSON answer, read through the owner's dot paths. Pure; the text is untrusted.
import type { RawNewsItem } from "../../../../shared/news/items";
import { MAX_RAW_ITEMS, NEWS_USER_AGENT, NewsParseError, type NewsAdapter } from "./types";
import { cut, parseDate, resolveLink } from "./adapterUtil";

const MAX_SEGMENTS = 10;
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** The value at a dot path: keys step into objects (own keys only), numbers into arrays. "" gives `obj` itself. */
export function at(obj: unknown, path: string): unknown {
  if (path === "") return obj;
  const parts = path.split(".");
  if (parts.length > MAX_SEGMENTS) return undefined;
  let cur: unknown = obj;
  for (const p of parts) {
    if (BAD_KEYS.has(p) || typeof cur !== "object" || cur === null) return undefined;
    if (Array.isArray(cur)) {
      if (!/^\d{1,6}$/.test(p)) return undefined;
      cur = cur[Number(p)];
    } else {
      if (!Object.hasOwn(cur, p)) return undefined;
      cur = (cur as Record<string, unknown>)[p];
    }
  }
  return cur;
}

const textOf = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? cut(x) : "");

function dateOf(x: unknown): number | null {
  if (typeof x === "number" && Number.isFinite(x) && x > 0) return x < 1e11 ? Math.round(x * 1000) : Math.round(x);
  return parseDate(x);
}

export const jsonAdapter: NewsAdapter = {
  kind: "json",
  requests: (source) => [{ url: source.url, headers: { Accept: "application/json", "User-Agent": NEWS_USER_AGENT } }],
  parse(bodies, source) {
    let doc: unknown;
    try {
      doc = JSON.parse(bodies[0] ?? "");
    } catch {
      throw new NewsParseError("This address did not answer with JSON.");
    }
    const found = at(doc, source.itemsAt);
    if (!Array.isArray(found)) {
      throw new NewsParseError(source.itemsAt === "" ? "The answer is not a list." : `No list was found at “${cut(source.itemsAt, 200)}”.`);
    }
    const out: RawNewsItem[] = [];
    for (const e of found) {
      if (out.length >= MAX_RAW_ITEMS) break;
      if (typeof e !== "object" || e === null) continue;
      const title = textOf(at(e, source.titleAt));
      if (!title.trim()) continue;
      const url = source.linkAt ? resolveLink(at(e, source.linkAt), source.url) : null;
      const id = ["id", "guid", "uuid"].map((k) => textOf(Object.hasOwn(e, k) ? (e as Record<string, unknown>)[k] : undefined)).find(Boolean);
      out.push({
        guid: cut(id || url || "", 2048),
        title,
        url,
        summary: source.summaryAt ? textOf(at(e, source.summaryAt)) : "",
        publishedAt: source.dateAt ? dateOf(at(e, source.dateAt)) : null,
        kind: null,
        state: null,
      });
    }
    return out;
  },
};
