// The contract every news adapter meets. An adapter is pure (no electron, no network): it says what to request for
// a source and turns the answers into raw items. newsFetch.ts makes the requests; newsCore.ts cleans what comes back.
import type { RawNewsItem } from "../../../../shared/news/items";
import type { NewsSourceFields, NewsSourceKind } from "../../../../shared/news/sources";

/** One GET. The address is checked by the guard before it is requested, whoever built it. */
export interface NewsRequest {
  url: string;
  headers: Record<string, string>;   // Accept and the like; never credentials
}

/** The part of a source an adapter may read. */
export type NewsAdapterSource = Pick<NewsSourceFields, "kind" | "url" | "api" | "itemsAt" | "titleAt" | "linkAt" | "dateAt" | "summaryAt">;

/** Thrown by an adapter for a failure whose text is already fit for the owner ("This is not an RSS or Atom feed."). */
export class NewsParseError extends Error {}

export interface NewsAdapter {
  kind: NewsSourceKind;
  /** One to MAX_REQUESTS requests. Throws NewsParseError when the source cannot be requested (a bad repository address). */
  requests(source: NewsAdapterSource): NewsRequest[];
  /**
   * `bodies[i]` answers `requests(source)[i]`. Returns items in the source's order, at most MAX_RAW_ITEMS. Must not
   * throw on odd entries (skip them); throws NewsParseError when the answer as a whole is not what the kind expects.
   */
  parse(bodies: readonly string[], source: NewsAdapterSource, now: number): RawNewsItem[];
}

export const MAX_REQUESTS = 3;
export const MAX_RAW_ITEMS = 100;
export const NEWS_USER_AGENT = "project-ops";
