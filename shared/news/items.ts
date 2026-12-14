// News items: what main keeps after reading a source, and what the page gets. Items are a cache (the `news_items`
// table): capped, never exported, refetched at will. All text is plain; no HTML ever reaches the page.
import type { NewsItemKind } from "./sources";

/** An incident or maintenance is `open` until its source says it is over; other kinds have no state. */
export type NewsItemState = "open" | "resolved" | null;

/** What an adapter returns for one entry, before main cleans, classifies and stores it. */
export interface RawNewsItem {
  guid: string;                  // stable within the source (feed guid, API id, or the link); "" = use the link or title
  title: string;                 // may still hold markup or entities; main cleans it
  url: string | null;            // absolute; main keeps it only if it is a safe https link
  summary: string;               // may hold markup; main cleans and cuts it
  publishedAt: number | null;    // ms; null = unknown (main uses the first time it saw the item)
  kind: NewsItemKind | null;     // null = the adapter cannot tell
  state: NewsItemState;
}

/** A stored item (main only). */
export interface NewsItem {
  id: string;                    // 16 hex, from the source id and the guid
  sourceId: string;
  guid: string;
  title: string;
  url: string | null;
  summary: string;
  kind: NewsItemKind;
  state: NewsItemState;
  publishedAt: number;
  fetchedAt: number;             // when main first saw it
}

/** What the page gets: no address, only whether there is one (`news:open` takes the id). */
export interface NewsItemView {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  summary: string;
  kind: NewsItemKind;
  state: NewsItemState;
  publishedAt: number;
  hasLink: boolean;
}

/** `news:items` and its push: the newest items and when the owner last looked at the News section. */
export interface NewsFeed { items: NewsItemView[]; seenAt: number | null }

/** One line of a test run (`news:source-test`). */
export interface NewsTestItem { title: string; kind: NewsItemKind; state: NewsItemState; publishedAt: number | null; hasLink: boolean }

export interface NewsRefreshState { running: boolean; lastRunAt: number | null; nextRunAt: number | null }
