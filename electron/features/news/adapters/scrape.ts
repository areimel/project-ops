// The `scrape` kind: the owner's CSS selectors pick items out of a web page. Text only; no markup is returned.
import { parse as parseHtml } from "node-html-parser";
import type { HTMLElement } from "node-html-parser";
import type { RawNewsItem } from "../../../../shared/news/items";
import { cut, parseDate, resolveLink } from "./adapterUtil";
import { MAX_RAW_ITEMS, NewsParseError } from "./types";
import type { NewsAdapter, NewsAdapterSource } from "./types";

const badSelector = (s: string) => new NewsParseError(`“${s}” is not a selector this app understands.`);
// Script, style and friends hold no readable text; the parser would otherwise count their content as text.
const NOISE = "script, style, noscript, template";

/** Every match of `selector` under `root`; a selector the parser rejects is an owner-readable error. */
function all(root: HTMLElement, selector: string): HTMLElement[] {
  try { return root.querySelectorAll(selector); } catch { throw badSelector(selector); }
}
function first(root: HTMLElement, selector: string): HTMLElement | null {
  return all(root, selector)[0] ?? null;
}
const text = (el: HTMLElement | null): string => (el ? el.structuredText.replace(/\s+/g, " ").trim() : "");

function titleOf(item: HTMLElement, at: string): string {
  return text(at ? first(item, at) : item);
}

function linkOf(item: HTMLElement, at: string, base: string): string | null {
  let el: HTMLElement | null;
  if (at) el = first(item, at);
  else el = item.tagName === "A" ? item : first(item, "a[href]");
  if (!el) return null;
  return resolveLink(el.getAttribute("href") ?? text(el), base);
}

function dateOf(item: HTMLElement, at: string): number | null {
  const el = at ? first(item, at) : first(item, "time");
  if (!el) return null;
  return parseDate(el.getAttribute("datetime") ?? text(el));
}

export const scrapeAdapter: NewsAdapter = {
  kind: "scrape",
  requests: (source) => [{ url: source.url, headers: { Accept: "text/html" } }],
  parse(bodies, source: NewsAdapterSource) {
    const itemsAt = source.itemsAt.trim();
    if (!itemsAt) throw new NewsParseError("Say which elements on the page are the items.");
    const root = parseHtml(bodies[0] ?? "");
    for (const el of root.querySelectorAll(NOISE)) el.remove();
    const nodes = all(root, itemsAt);
    if (nodes.length === 0) throw new NewsParseError(`Nothing on the page matched “${itemsAt}”.`);
    const out: RawNewsItem[] = [];
    for (const node of nodes) {
      const title = cut(titleOf(node, source.titleAt.trim()));
      if (!title) continue;
      const url = linkOf(node, source.linkAt.trim(), source.url);
      const summaryAt = source.summaryAt.trim();
      out.push({
        guid: url ?? title,
        title,
        url,
        summary: summaryAt ? cut(text(first(node, summaryAt))) : "",
        publishedAt: dateOf(node, source.dateAt.trim()),
        kind: null,
        state: null
      });
      if (out.length >= MAX_RAW_ITEMS) break;
    }
    return out;
  }
};
