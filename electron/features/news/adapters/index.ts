// The one registry of news adapters: a source's kind picks how it is requested and parsed. A further kind is one
// adapter file, one entry here and a value in NEWS_SOURCE_KINDS (docs/guides/add-a-news-source-type.md).
import type { NewsSourceKind } from "../../../../shared/news/sources";
import { apiAdapter } from "./api";
import { jsonAdapter } from "./json";
import { rssAdapter } from "./rss";
import { scrapeAdapter } from "./scrape";
import type { NewsAdapter } from "./types";

export const ADAPTERS: Record<NewsSourceKind, NewsAdapter> = {
  rss: rssAdapter, json: jsonAdapter, api: apiAdapter, scrape: scrapeAdapter,
};
