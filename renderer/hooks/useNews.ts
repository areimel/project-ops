import { useSyncExternalStore } from "react";
import type { NewsFeed, NewsRefreshState, NewsTestItem } from "../../shared/news/items";
import type { NewsSourcePatch, NewsSourceView } from "../../shared/news/sources";
import { createPushStore } from "./pushStore";

const sourcesStore = createPushStore<NewsSourceView[]>({
  load: () => window.app.invoke("news:sources"),
  subscribe: (onPush) => window.app.on("news:sources-changed", onPush),
  initial: [],
});

const EMPTY_FEED: NewsFeed = { items: [], seenAt: null };
const feedStore = createPushStore<NewsFeed>({
  load: () => window.app.invoke("news:items"),
  subscribe: (onPush) => window.app.on("news:items-changed", onPush),
  initial: EMPTY_FEED,
});

const refreshStore = createPushStore<NewsRefreshState>({
  load: () => window.app.invoke("news:refresh-state"),
  subscribe: (onPush) => window.app.on("news:refresh-state-changed", onPush),
  initial: { running: false, lastRunAt: null, nextRunAt: null },
});

const sourcesApi = {
  reload: () => sourcesStore.reload(),
  /** `{ preset: id }` alone switches a catalogue entry on. */
  create: (patch: NewsSourcePatch): Promise<NewsSourceView> => window.app.invoke("news:source-create", patch),
  update: (id: string, patch: NewsSourcePatch): Promise<NewsSourceView> => window.app.invoke("news:source-update", id, patch),
  remove: (id: string): Promise<void> => window.app.invoke("news:source-remove", id),
  /** Fetches and parses a draft without storing anything. */
  test: (patch: NewsSourcePatch): Promise<NewsTestItem[]> => window.app.invoke("news:source-test", patch),
};

const feedApi = {
  reload: () => feedStore.reload(),
  /** One source, or null for every enabled one. */
  refresh: (id: string | null): Promise<void> => window.app.invoke("news:refresh", id),
  open: (id: string): Promise<void> => window.app.invoke("news:open", id),
  markSeen: (): Promise<void> => window.app.invoke("news:mark-seen"),
};

type Status = "loading" | "ready" | "error";

/** The owner's news sources; the list changes only when main pushes `news:sources-changed`. */
export function useNewsSources(): { sources: NewsSourceView[]; status: Status; error: string | null } & typeof sourcesApi {
  const snap = useSyncExternalStore(sourcesStore.subscribe, sourcesStore.getSnapshot);
  return { sources: snap.value, status: snap.status, error: snap.error, ...sourcesApi };
}

/** The newest items and the seen time; follows `news:items-changed`. */
export function useNewsFeed(): { feed: NewsFeed; status: Status; error: string | null } & typeof feedApi {
  const snap = useSyncExternalStore(feedStore.subscribe, feedStore.getSnapshot);
  return { feed: snap.value, status: snap.status, error: snap.error, ...feedApi };
}

/** Whether a news refresh is running and when the last and next ones are. */
export function useNewsRefreshState(): NewsRefreshState {
  return useSyncExternalStore(refreshStore.subscribe, refreshStore.getSnapshot).value;
}
