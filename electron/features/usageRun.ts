// Runs the usage refresh and its schedule. One refresh at a time by counter: a newer refresh, a data import or
// reset, or shutdown supersedes the running one, which then stops at its next check and writes nothing more. After
// every await the record is read again, because it may have been removed or edited meanwhile.
import {
  PROVIDER_LABELS, isLiveProvider, type ServiceRecord, type UsageRefreshState,
} from "../../shared/usage/services";
import { isSuperseded, supersededError } from "../../shared/superseded";
import { emit } from "../ipc/handle";
import { getSettings, onSettingsChanged } from "../store/settings";
import { servicesStore } from "../store/services";
import { getToken, tokenIds } from "../store/tokens";
import { log } from "./logger";
import { initServices } from "./usage";
import {
  CHECK_INTERVAL_MS, FETCH_TIMEOUT_MS, FIRST_RUN_DELAY_MS, applyReading, cloudflareRequest, githubRequest, isRunDue,
  nextRunAt, parseCloudflareUsage, parseGithubUsage, type UsageRequest,
} from "./usageCore";
import { UsageError, fetchJson } from "./usageFetch";

const CONCURRENCY = 2;

let latest = 0;
let state: UsageRefreshState = { running: false, lastRunAt: null, nextRunAt: null };
const inflight = new Set<AbortController>();
let firstTimer: ReturnType<typeof setTimeout> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let unsubSettings: (() => void) | null = null;

export const refreshState = (): UsageRefreshState => ({ ...state });

function setState(patch: Partial<UsageRefreshState>): void {
  state = { ...state, ...patch };
  emit("usage:refresh-state-changed", refreshState());
}

const schedule = (): number | null => nextRunAt(state.lastRunAt, getSettings().usageRefreshHours, Date.now());

/** Supersedes a running refresh and aborts its requests. */
export function invalidateUsage(): void {
  latest++;
  for (const c of inflight) c.abort();
  inflight.clear();
  if (state.running) setState({ running: false });
}

/** Stops the timers and any refresh. Called from the real shutdown path. */
export function shutdownUsage(): void {
  if (firstTimer) clearTimeout(firstTimer);
  if (tickTimer) clearInterval(tickTimer);
  firstTimer = tickTimer = null;
  unsubSettings?.();
  unsubSettings = null;
  invalidateUsage();
}

function requestFor(rec: ServiceRecord, now: number): { req: UsageRequest; key: string } {
  return rec.provider === "github"
    ? { req: githubRequest(rec.account, rec.accountKind, now), key: "actions-minutes" }
    : { req: cloudflareRequest(rec.account, now), key: "workers-requests" };
}

function fail(id: string, message: string): void {
  if (servicesStore().get(id)) servicesStore().update(id, { lastError: message.slice(0, 200) }, { keepUpdatedAt: true });
}

function errorText(e: unknown, provider: string): string {
  if (e instanceof UsageError) return e.message;
  if (e instanceof Error && e.name === "AbortError") return "The request timed out.";
  if (e instanceof Error && !(e.message.includes("fetch") || e.message.includes("net::"))) return e.message;
  return `Could not reach ${provider}.`;
}

/** Fetches one service. Throws supersededError() when replaced; any other failure is stored as the service's lastError. */
async function refreshOne(first: ServiceRecord, isCurrent: () => boolean): Promise<void> {
  const check = (): void => { if (!isCurrent()) throw supersededError(); };
  const label = PROVIDER_LABELS[first.provider];
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  inflight.add(ctl);
  try {
    const token = await getToken(first.id);
    check();
    if (token === null) { fail(first.id, "The saved token could not be read. Enter it again."); return; }
    const now = Date.now();
    const { req, key } = requestFor(first, now);
    const json = await fetchJson(first.provider, req, token, ctl.signal);
    check();
    const used = first.provider === "github" ? parseGithubUsage(json, now) : parseCloudflareUsage(json);
    const rec = servicesStore().get(first.id);
    // Gone, or pointed at another account while the request ran: the reading is not this service's.
    if (!rec || rec.account !== first.account || rec.accountKind !== first.accountKind) return;
    servicesStore().update(rec.id, { meters: applyReading(rec.meters, key, used, now), lastFetchedAt: now, lastError: null }, { keepUpdatedAt: true });
  } catch (e) {
    if (isSuperseded(e) || !isCurrent()) throw isSuperseded(e) ? e : supersededError();
    log.warn("usage", `Refresh of a ${first.provider} service failed.`, e instanceof Error ? e.name : "error");
    fail(first.id, errorText(e, label));
  } finally {
    clearTimeout(timer);
    inflight.delete(ctl);
  }
}

/** The live services with a token (or just `id`). Throws an owner-readable error for an explicit id that cannot refresh. */
function targets(id: string | null): ServiceRecord[] {
  const ids = tokenIds();
  if (id !== null) {
    const rec = servicesStore().get(id);
    if (!rec) throw new Error("Not found");
    if (!isLiveProvider(rec.provider)) throw new Error("A custom service has no live usage.");
    if (!ids.has(id)) throw new Error("Add an API token first.");
    return [rec];
  }
  return servicesStore().list().filter((r) => isLiveProvider(r.provider) && ids.has(r.id));
}

/** Refreshes `id`, or every live service with a token. Returns quietly when superseded. */
export async function refresh(id: string | null): Promise<void> {
  const list = targets(id);
  if (list.length === 0) return;
  const mine = ++latest;
  const isCurrent = (): boolean => mine === latest;
  setState({ running: true });
  try {
    const queue = [...list];
    const worker = async (): Promise<void> => {
      for (let rec = queue.shift(); rec; rec = queue.shift()) {
        if (!isCurrent()) throw supersededError();
        const fresh = servicesStore().get(rec.id);
        if (fresh) await refreshOne(fresh, isCurrent);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker));
    if (isCurrent()) { const now = Date.now(); state = { ...state, lastRunAt: now }; setState({ running: false, nextRunAt: schedule() }); }
  } catch (e) {
    if (!isSuperseded(e)) throw e;
  }
}

function tick(): void {
  const hours = getSettings().usageRefreshHours;
  if (state.running || !isRunDue(state.lastRunAt, hours, Date.now())) return;
  if (targets(null).length === 0) return;
  refresh(null).catch((e) => log.warn("usage", "A scheduled refresh failed.", e instanceof Error ? e.message : String(e)));
}

/** Pushes service changes to the page and starts the schedule: a first run after a minute, then a check every 15 minutes. */
export function initUsage(): void {
  if (tickTimer || firstTimer) return;
  initServices();
  state = { ...state, nextRunAt: nextRunAt(null, getSettings().usageRefreshHours, Date.now()) };
  firstTimer = setTimeout(tick, FIRST_RUN_DELAY_MS);
  tickTimer = setInterval(tick, CHECK_INTERVAL_MS);
  firstTimer.unref();
  tickTimer.unref();
  unsubSettings = onSettingsChanged((s) => {
    const next = nextRunAt(state.lastRunAt, s.usageRefreshHours, Date.now());
    if (next !== state.nextRunAt) setState({ nextRunAt: next });
  });
}
