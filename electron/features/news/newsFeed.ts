// What the page reads and is pushed: the source list and the feed. Split from news.ts so newsRun.ts can push too.
import type { NewsFeed } from "../../../shared/news/items";
import { NEWS_LIMITS, toNewsSourceView, type NewsSourceView } from "../../../shared/news/sources";
import { emit } from "../../ipc/handle";
import { getSeenAt, listItems } from "../../store/newsItems";
import { newsSourcesStore } from "../../store/newsSources";
import { buildFeed } from "./newsRunCore";

export const listSources = (): NewsSourceView[] => newsSourcesStore().list().map(toNewsSourceView);

/** Enabled sources' items only, newest first. Reads everything stored, then cuts to the view size. */
export function feed(): NewsFeed {
  return buildFeed(listItems(NEWS_LIMITS.max * NEWS_LIMITS.perSource), newsSourcesStore().list(), getSeenAt(), NEWS_LIMITS.view);
}

export const pushFeed = (): void => emit("news:items-changed", feed());

/** After an import or reset: the page re-reads both lists. */
export function pushAll(): void {
  emit("news:sources-changed", listSources());
  pushFeed();
}

let initialised = false;

/** Subscribes the page push to the store, once. */
export function initNewsSources(): void {
  if (initialised) return;
  initialised = true;
  newsSourcesStore().onChange(() => emit("news:sources-changed", listSources()));
}
