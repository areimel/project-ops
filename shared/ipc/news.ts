import type { NewsFeed, NewsRefreshState, NewsTestItem } from "../news/items";
import type { NewsSourcePatch, NewsSourceView } from "../news/sources";
import { event, invoke } from "./define";

// The news feed (Resources screen, dashboard preview, the shell's strip). Sources are the owner's; items are a cache
// main fills. An address travels page -> main only inside a healed NewsSourcePatch (create, update, test) and main
// checks it again before every request. Items are opened by id; no channel returns an item's address.
export const newsIpc = {
  "news:sources": invoke<[], NewsSourceView[]>(),
  "news:source-create": invoke<[patch: NewsSourcePatch], NewsSourceView>(),             // `{ preset: id }` alone switches a preset on
  "news:source-update": invoke<[id: string, patch: NewsSourcePatch], NewsSourceView>(), // kind and preset in a patch are ignored
  "news:source-remove": invoke<[id: string], void>(),                                   // also deletes its items
  "news:source-test": invoke<[patch: NewsSourcePatch], NewsTestItem[]>(),               // fetches and parses; stores nothing
  "news:items": invoke<[], NewsFeed>(),
  "news:refresh": invoke<[id: string | null], void>(),                                  // null = every enabled source
  "news:refresh-state": invoke<[], NewsRefreshState>(),
  "news:open": invoke<[id: string], void>(),                                            // an item's link, https only
  "news:mark-seen": invoke<[], void>(),
  "news:sources-changed": event<NewsSourceView[]>(),
  "news:items-changed": event<NewsFeed>(),
  "news:refresh-state-changed": event<NewsRefreshState>(),
} as const;
