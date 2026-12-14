// The news feature: what electron/ipc/news.ts calls. Patches from the page are untrusted and healed here; an address
// is checked by the guard on create, on a changed update and on test (and again before every request). Items come
// only from newsRun.ts. No address is ever logged.
import type { NewsFeed, NewsTestItem } from "../../../shared/news/items";
import {
  NEWS_LIMITS, NEWS_MESSAGES, healNewsSourcePatch, newsSourcePatchProblem, presetFields, toNewsSourceView,
  type NewsSourceFields, type NewsSourcePatch, type NewsSourceView,
} from "../../../shared/news/sources";
import { findPreset } from "../../../shared/news/presets";
import { getItem, replaceSourceItems, setSeenAt } from "../../store/newsItems";
import { newsSourcesStore } from "../../store/newsSources";
import { openExternalHttps } from "../links";
import { log } from "../logger";
import { ADAPTERS } from "./adapters";
import { feed, listSources, pushFeed } from "./newsFeed";
import { checkNewsUrl, NEWS_FETCH_TIMEOUT_MS } from "./newsGuard";
import { newsErrorText, toTestItems } from "./newsCore";
import { BUSY_TEXT, MAX_TESTS, feedEdited } from "./newsRunCore";
import { parseInWorker } from "./newsParse";
import { fetchBodies, generation, isCurrent, refresh, trackedAbort } from "./newsRun";
import { supersededError } from "../../../shared/superseded";

export { feed, initNewsSources, listSources, pushFeed } from "./newsFeed";

const fail = (text: string): never => { throw new Error(text); };
let tests = 0;   // test runs going now

/** Starts a refresh of one source without waiting for it; a failure is logged, never thrown. */
function kick(id: string): void {
  try {
    refresh(id).catch((e) => log.warn("news", "A refresh could not finish.", e instanceof Error ? e.message : String(e)));
  } catch (e) {
    log.warn("news", "A refresh could not start.", e instanceof Error ? e.message : String(e));
  }
}

export function createSource(raw: unknown): NewsSourceView {
  const store = newsSourcesStore();
  if (store.list().length >= NEWS_LIMITS.max) fail(NEWS_MESSAGES.full);
  const patch = healNewsSourcePatch(raw);
  let fields: Partial<NewsSourceFields>;
  if (patch.preset) {
    const preset = findPreset(patch.preset) ?? fail(NEWS_MESSAGES.preset);
    if (store.list().some((s) => s.preset === preset.id)) fail(NEWS_MESSAGES.duplicate);
    fields = presetFields(preset);   // every other key the page sent is ignored
  } else {
    const kind = patch.kind ?? "rss";
    const problem = newsSourcePatchProblem(raw, kind, true) ?? checkNewsUrl(patch.url ?? "");
    if (problem) fail(problem);
    fields = { ...patch, kind, preset: "" };   // a preset id from the page never marks an owner's own source
  }
  const rec = store.create(fields);
  pushFeed();
  if (rec.enabled) kick(rec.id);
  return toNewsSourceView(rec);
}

export function updateSource(id: string, raw: unknown): NewsSourceView {
  const store = newsSourcesStore();
  const old = store.get(id);
  if (!old) return fail("Not found");
  const problem = newsSourcePatchProblem(raw, old.kind, false);
  if (problem) fail(problem);
  const { kind: _kind, preset: _preset, ...patch } = healNewsSourcePatch(raw);
  if (patch.url !== undefined && patch.url !== old.url) {
    const bad = checkNewsUrl(patch.url);
    if (bad) fail(bad);
  }
  const moved = feedEdited(old, patch);
  // A reading belongs to the feed it came from, and a preset pointed elsewhere is the owner's own source now.
  const next: Partial<NewsSourceFields> = moved ? { ...patch, preset: "", lastError: null, lastFetchedAt: null } : patch;
  const rec = store.update(id, next);
  if (moved) replaceSourceItems(id, []);
  pushFeed();   // items of a source switched off or re-pointed leave the feed
  if (rec.enabled && (moved || (patch.enabled === true && !old.enabled))) kick(id);
  return toNewsSourceView(rec);
}

export function removeSource(id: string): void {
  newsSourcesStore().remove(id);   // its items go with it (ON DELETE CASCADE)
  pushFeed();
}

/** Fetches and parses a draft and shows up to five items; stores nothing. */
export async function testSource(raw: unknown): Promise<NewsTestItem[]> {
  const patch = healNewsSourcePatch(raw);
  const kind = patch.kind ?? "rss";
  const problem = newsSourcePatchProblem(raw, kind, true) ?? checkNewsUrl(patch.url ?? "");
  if (problem) fail(problem);
  const source = {
    kind, url: patch.url ?? "", api: patch.api ?? "", itemsAt: patch.itemsAt ?? "", titleAt: patch.titleAt ?? "",
    linkAt: patch.linkAt ?? "", dateAt: patch.dateAt ?? "", summaryAt: patch.summaryAt ?? "",
  } as const;
  if (tests >= MAX_TESTS) fail(BUSY_TEXT);
  const gen = generation();
  const check = (): void => { if (!isCurrent(gen)) throw supersededError(); };
  const { ctl, done } = trackedAbort(NEWS_FETCH_TIMEOUT_MS * 3);
  tests++;
  try {
    const adapter = ADAPTERS[kind];
    const bodies = await fetchBodies(adapter.requests(source), ctl.signal, check);
    const now = Date.now();
    return toTestItems(await parseInWorker(bodies, source, now, ctl.signal), patch.itemKind ?? "auto", now);
  } catch (e) {
    throw new Error(newsErrorText(e));
  } finally {
    tests--;
    done();
  }
}

export function openItem(id: string): void {
  const item = getItem(id);
  if (!item) fail("Not found");
  if (!item?.url) return fail("This item has no link to open.");
  if (!openExternalHttps(item.url)) fail("This item has no link to open.");
}

/** The owner has looked at the News section: items older than now are no longer new. */
export function markSeen(): void {
  setSeenAt(Date.now());
  pushFeed();
}

export type { NewsFeed, NewsSourcePatch };
