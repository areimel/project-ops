// Runs the news refresh and its schedule, modelled on usageRun.ts. An import, reset or shutdown supersedes every
// running refresh by counter; it stops at its next check and writes nothing more. One full refresh at a time (a
// second call joins it); a single-source refresh runs beside it and never moves the schedule. After every await the
// record is read again: it may have been removed, or pointed at another feed, meanwhile.
import type { NewsRefreshState } from "../../../shared/news/items";
import { type NewsSourceRecord } from "../../../shared/news/sources";
import { isSuperseded, supersededError } from "../../../shared/superseded";
import { emit } from "../../ipc/handle";
import { itemsOf, replaceSourceItems } from "../../store/newsItems";
import { newsSourcesStore } from "../../store/newsSources";
import { getSettings, onSettingsChanged } from "../../store/settings";
import { log } from "../logger";
import { nextRunAt } from "../scheduleCore";
import { ADAPTERS } from "./adapters";
import type { NewsRequest } from "./adapters/types";
import { fetchNewsText } from "./newsFetch";
import { newsHost } from "./newsGuard";
import { newsErrorText, toItems } from "./newsCore";
import { parseInWorker } from "./newsParse";
import { initNewsSources, pushFeed } from "./newsFeed";
import {
  CHECK_INTERVAL_MS, CONCURRENCY, type FeedTarget, FIRST_RUN_DELAY_MS, SOURCE_DEADLINE_MS, newsIntervalMs, newsScheduleMinutes, canJoinRun, refreshTargets, sameFeed, shouldRunNews,
} from "./newsRunCore";

let latest = 0;
let active = 0;                               // refreshes running, full or single
let fullRun: Promise<void> | null = null;
// One refresh per source and feed at a time; a second call for the same feed joins it, one for a re-pointed feed starts its own.
const singleRuns = new Map<string, { target: FeedTarget; run: Promise<void> }>();
let state: NewsRefreshState = { running: false, lastRunAt: null, nextRunAt: null };
const inflight = new Set<AbortController>();
let firstTimer: ReturnType<typeof setTimeout> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let unsubSettings: (() => void) | null = null;

const finished = new Set<() => void>();

/** Called after each refresh, full or single, that ran to its end (not after a superseded one or a test). */
export function onRefreshFinished(listener: () => void): () => void {
  finished.add(listener);
  return () => { finished.delete(listener); };
}

function tellFinished(): void {
  for (const listener of finished) {
    try { listener(); } catch (e) { log.warn("news", "A step after the refresh failed.", e instanceof Error ? e.message : String(e)); }
  }
}

export const refreshState = (): NewsRefreshState => ({ ...state });

function setState(patch: Partial<NewsRefreshState>): void {
  state = { ...state, ...patch };
  emit("news:refresh-state-changed", refreshState());
}

const schedule = (): number | null => nextRunAt(state.lastRunAt, newsIntervalMs(newsScheduleMinutes(getSettings())), Date.now(), FIRST_RUN_DELAY_MS);

/** The generation a caller started in; compare with `isCurrent` after every await. */
export const generation = (): number => latest;
export const isCurrent = (gen: number): boolean => gen === latest;

/** Supersedes a running refresh and aborts its requests. */
export function invalidateNews(): void {
  latest++;
  for (const c of inflight) c.abort();
  inflight.clear();
  fullRun = null;   // an aborted run does nothing; a refresh from now on must start its own
  singleRuns.clear();
  if (state.running) setState({ running: false });
}

/** Stops the timers and any refresh. Called from the real shutdown path. */
export function shutdownNews(): void {
  if (firstTimer) clearTimeout(firstTimer);
  if (tickTimer) clearInterval(tickTimer);
  firstTimer = tickTimer = null;
  unsubSettings?.();
  unsubSettings = null;
  invalidateNews();
}

/** An AbortController that fires after `ms` and is aborted by invalidate or shutdown; `done()` releases it. */
export function trackedAbort(ms: number): { ctl: AbortController; done: () => void } {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  inflight.add(ctl);
  return { ctl, done: () => { clearTimeout(timer); inflight.delete(ctl); } };
}

/**
 * The answers to `reqs`, in order. The first must succeed; a later failure gives "" (some Statuspage sites have no
 * maintenance endpoint), unless it was an abort or the run was superseded (`check` throws).
 */
export async function fetchBodies(reqs: readonly NewsRequest[], signal: AbortSignal, check: () => void): Promise<string[]> {
  const bodies: string[] = [];
  for (const [i, req] of reqs.entries()) {
    try {
      bodies.push(await fetchNewsText(req, signal));
    } catch (e) {
      check();
      if (i === 0 || signal.aborted) throw e;
      bodies.push("");
    }
    check();
  }
  return bodies;
}

/** Stores an error unless the source was removed or re-pointed meanwhile; a failed write is logged, never thrown. */
function fail(first: NewsSourceRecord, e: unknown): void {
  try {
    const rec = newsSourcesStore().get(first.id);
    if (rec && sameFeed(rec, first)) newsSourcesStore().update(first.id, { lastError: newsErrorText(e) }, { keepUpdatedAt: true });
  } catch (err) {
    log.warn("news", "Could not store a refresh error.", err instanceof Error ? err.message : String(err));
  }
}

/** Fetches one source. Returns true when its stored items changed. Throws supersededError() when replaced; any other failure is stored as lastError. */
async function refreshOne(first: NewsSourceRecord, current: () => boolean): Promise<boolean> {
  const check = (): void => { if (!current()) throw supersededError(); };
  const { ctl, done } = trackedAbort(SOURCE_DEADLINE_MS);
  try {
    const adapter = ADAPTERS[first.kind];
    const bodies = await fetchBodies(adapter.requests(first), ctl.signal, check);
    const now = Date.now();
    const raw = await parseInWorker(bodies, first, now, ctl.signal);
    check();
    const rec = newsSourcesStore().get(first.id);
    if (!rec || !sameFeed(rec, first)) return false;   // gone, or pointed at another feed while the request ran
    const changed = replaceSourceItems(rec.id, toItems(raw, { id: rec.id, itemKind: rec.itemKind }, itemsOf(rec.id), now));
    newsSourcesStore().update(rec.id, { lastError: null, lastFetchedAt: now }, { keepUpdatedAt: true });
    return changed;
  } catch (e) {
    if (isSuperseded(e) || !current()) throw isSuperseded(e) ? e : supersededError();
    log.warn("news", `Refresh of a ${first.kind} source (${newsHost(first.url)}) failed.`, e instanceof Error ? e.name : "error");
    fail(first, e);
    return false;
  } finally {
    done();
  }
}

async function run(list: NewsSourceRecord[], full: boolean): Promise<void> {
  const gen = latest;
  const current = (): boolean => isCurrent(gen);
  active++;
  if (!state.running) setState({ running: true });
  try {
    const queue = [...list];
    const worker = async (): Promise<void> => {
      for (let rec = queue.shift(); rec; rec = queue.shift()) {
        if (!current()) throw supersededError();
        const fresh = newsSourcesStore().get(rec.id);
        if (fresh && await refreshOne(fresh, current) && current()) pushFeed();
      }
    };
    // Every worker has unwound before the run is over, so "running" never clears while a request is still being aborted.
    const ends = await Promise.allSettled(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker));
    const failed = ends.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) throw failed.reason;
    if (full && current()) { state = { ...state, lastRunAt: Date.now() }; setState({ nextRunAt: schedule() }); }
    if (current()) tellFinished();
  } catch (e) {
    if (!isSuperseded(e)) throw e;
  } finally {
    active--;
    if (active === 0 && state.running) setState({ running: false });
  }
}

/** Refreshes `id` (even when disabled), or every enabled source (joining a full refresh already running). Quiet when superseded. */
export function refresh(id: string | null): Promise<void> {
  const list = refreshTargets(newsSourcesStore().list(), id);
  if (list === null) throw new Error("Not found");
  if (list.length === 0) return Promise.resolve();
  if (id !== null) {
    const going = singleRuns.get(id);
    if (going && canJoinRun(going.target, list[0])) return going.run;
    const one = run(list, false);
    const entry = { target: { ...list[0] } as FeedTarget, run: one };
    singleRuns.set(id, entry);
    const forget = (): void => { if (singleRuns.get(id) === entry) singleRuns.delete(id); };
    one.then(forget, forget);
    return one;
  }
  if (fullRun) return fullRun;
  const p = run(list, true);
  fullRun = p;
  const clear = (): void => { if (fullRun === p) fullRun = null; };
  p.then(clear, clear);
  return p;
}

function tick(): void {
  const enabled = newsSourcesStore().list().filter((s) => s.enabled).length;
  if (fullRun || !shouldRunNews(state.lastRunAt, newsScheduleMinutes(getSettings()), Date.now(), enabled)) return;
  let due: Promise<void>;
  try { due = refresh(null); } catch (e) {   // e.g. a database saved by a newer version cannot be listed
    log.warn("news", "A scheduled refresh could not start.", e instanceof Error ? e.message : String(e));
    return;
  }
  due.catch((e) => log.warn("news", "A scheduled refresh failed.", e instanceof Error ? e.message : String(e)));
}

/** Pushes source changes to the page and starts the schedule: a first run after 30 s, then a check every minute. */
export function initNews(): void {
  if (tickTimer || firstTimer) return;
  initNewsSources();
  state = { ...state, nextRunAt: schedule() };
  firstTimer = setTimeout(tick, FIRST_RUN_DELAY_MS);
  tickTimer = setInterval(tick, CHECK_INTERVAL_MS);
  firstTimer.unref();
  tickTimer.unref();
  unsubSettings = onSettingsChanged((s) => {
    const next = nextRunAt(state.lastRunAt, newsIntervalMs(newsScheduleMinutes(s)), Date.now(), FIRST_RUN_DELAY_MS);
    if (next !== state.nextRunAt) setState({ nextRunAt: next });
  });
}
