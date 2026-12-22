// Research on one item, the pure part: related feed items, the article cut to size, and the numbered sources.
import { NEWS_AGENT_LIMITS, type NewsResearchSource } from "../../../../../shared/ai/newsAgent";
import { text } from "../../../../../shared/collections/heal";
import type { NewsItemView } from "../../../../../shared/news/items";

export const RELATED_MAX = 6;
const RELATED_DAYS = 30;       // the same source counts as related within this many days
const SIMILAR = 0.2;           // the least title overlap that relates two items of different sources
const DAY_MS = 86_400_000;

// Words that say what sort of item it is, not what it is about.
const STOP = new Set(("a an and are as at be by for from has have how in into is it its new not now of on or our that the this to "
  + "was we what when will with you your release released releases version update updates updated available announcing "
  + "incident issue issues status maintenance scheduled resolved investigating degraded elevated errors performance").split(" "));

/** The words of a title that can identify its subject; a version number ("9.1.0") is one word. */
export function titleTokens(title: string): Set<string> {
  const found = title.toLowerCase().match(/[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*/gu) ?? [];
  return new Set(found.map((w) => w.replace(/^v(?=\d)/, "")).filter((w) => w.length > 1 && !STOP.has(w)));
}

/** 0 to 1: the shared identifying words over all of them (Dice). */
export function titleSimilarity(a: string, b: string): number {
  const x = titleTokens(a);
  const y = titleTokens(b);
  if (x.size === 0 || y.size === 0) return 0;
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}

export interface Article { text: string; truncated: boolean }

/** Up to RELATED_MAX other items: a similar title anywhere, or the same source within a month; the closest first. */
export function pickRelated(item: NewsItemView, items: readonly NewsItemView[]): NewsItemView[] {
  return items
    .filter((other) => other.id !== item.id)
    .map((other) => {
      const similar = titleSimilarity(item.title, other.title);
      const days = Math.abs(item.publishedAt - other.publishedAt) / DAY_MS;
      const same = other.sourceId === item.sourceId && days <= RELATED_DAYS;
      // Overlap decides; the same source and a close date order what overlaps equally.
      return { other, related: similar >= SIMILAR || same, score: similar * 2 + (same ? 0.3 : 0) + Math.max(0, 0.2 - days / 100) };
    })
    .filter((r) => r.related)
    .sort((a, b) => b.score - a.score || b.other.publishedAt - a.other.publishedAt)
    .slice(0, RELATED_MAX)
    .map((r) => r.other);
}

/** An article cut to `max` characters at a paragraph, else a line, a sentence or a word. */
export function clipArticle(raw: string, max: number = NEWS_AGENT_LIMITS.articleChars): Article {
  const whole = text(raw, Number.MAX_SAFE_INTEGER).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  if (whole.length <= max) return { text: whole, truncated: false };
  const cut = whole.slice(0, max);
  for (const [end, keep] of [["\n\n", 0], ["\n", 0], [". ", 1], [" ", 0]] as const) {
    const at = cut.lastIndexOf(end);
    if (at >= max / 2) return { text: cut.slice(0, at + keep).trimEnd(), truncated: true };
  }
  return { text: cut, truncated: true };
}

/** One line under the brief. The page opens it through `news:open` with the id; null when there is no link. */
export type ResearchSource = NewsResearchSource;

const hasText = (article: Article | null): article is Article => article !== null && article.text.trim() !== "";

/** The article as the prompt uses it: null when there is nothing to read. */
export const usableArticle = (article: Article | null): Article | null => (hasText(article) ? article : null);

/**
 * The numbers the brief cites: the linked article, the item's own feed entry, then the related items. The article
 * has its number whenever the item has a link, read or not, so the page can list the sources before the fetch.
 */
export function researchSources(item: NewsItemView, related: readonly NewsItemView[]): ResearchSource[] {
  const id = (i: NewsItemView): string | null => (i.hasLink ? i.id : null);
  return [
    ...(item.hasLink ? [{ title: item.title, itemId: id(item) }] : []),
    ...[item, ...related].map((i) => ({ title: `${i.title} (${i.sourceName} feed)`, itemId: id(i) })),
  ].map((s, i) => ({ n: i + 1, ...s }));
}
