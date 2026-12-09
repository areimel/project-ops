// The services feature: what electron/ipc/usage.ts calls for the list, edits and tokens. Patches from the page are
// untrusted and healed here. Live meters' readings come only from usageRun.ts; the page's patch never sets them.
import {
  SERVICE_LIMITS, SERVICE_MESSAGES, healServicePatch, isLiveProvider, normalizeMeters, servicePatchProblem, toServiceView,
  type Meter, type ServiceFields, type ServiceProvider, type ServiceRecord, type ServiceView,
} from "../../shared/usage/services";
import { emit } from "../ipc/handle";
import { servicesStore } from "../store/services";
import { hasToken, setToken, tokenIds } from "../store/tokens";
import { openExternalHttps } from "./links";
import { log } from "./logger";

export const listViews = (): ServiceView[] => {
  const ids = tokenIds();
  return servicesStore().list().map((r) => toServiceView(r, ids.has(r.id)));
};

let initialised = false;

/** Subscribes the page push to the store, once. */
export function initServices(): void {
  if (initialised) return;
  initialised = true;
  servicesStore().onChange(() => emit("usage:changed", listViews()));
}

const view = (rec: ServiceRecord): ServiceView => toServiceView(rec, hasToken(rec.id));

function check(raw: unknown, requireAll: boolean): void {
  const problem = servicePatchProblem(raw, requireAll);
  if (problem) throw new Error(problem);
}

/** Live meters: the limit comes from the page, the reading from `old` (or nothing). */
function liveMeters(provider: ServiceProvider, sent: readonly Meter[], old: readonly Meter[]): Meter[] {
  return normalizeMeters(provider, sent.map((m) => {
    const was = old.find((o) => o.key === m.key);
    return { ...m, used: was?.used ?? null, fetchedAt: was?.fetchedAt ?? null };
  }));
}

/** Custom meters: the page's values; fetchedAt is the time of the change (kept when used did not change). */
function customMeters(sent: readonly Meter[], old: readonly Meter[], now: number): Meter[] {
  return normalizeMeters("custom", sent.map((m) => {
    const was = old.find((o) => o.key === m.key);
    const same = was !== undefined && was.used === m.used;
    return { ...m, fetchedAt: m.used === null ? null : same ? was.fetchedAt : now };
  }));
}

export function create(raw: unknown): ServiceView {
  const store = servicesStore();
  if (store.list().length >= SERVICE_LIMITS.max) throw new Error(SERVICE_MESSAGES.full);
  check(raw, true);
  const patch = healServicePatch(raw);
  const provider = patch.provider ?? "custom";
  const sent = patch.meters ?? [];
  const meters = isLiveProvider(provider) ? liveMeters(provider, sent, []) : customMeters(sent, [], Date.now());
  return view(store.create({ ...patch, provider, meters }));
}

export function update(id: string, raw: unknown): ServiceView {
  const store = servicesStore();
  const old = store.get(id);
  if (!old) throw new Error("Not found");
  check(raw, false);
  const { provider: _ignored, ...patch } = healServicePatch(raw);
  const live = isLiveProvider(old.provider);
  if (live && patch.account === "") throw new Error(SERVICE_MESSAGES.account);
  const next: Partial<ServiceFields> = { ...patch };
  const moved = live && ((patch.account !== undefined && patch.account !== old.account) ||
    (patch.accountKind !== undefined && patch.accountKind !== old.accountKind));
  const base = moved ? old.meters.map((m) => ({ ...m, used: null, fetchedAt: null })) : old.meters;
  if (patch.meters !== undefined) {
    next.meters = live ? liveMeters(old.provider, patch.meters, base) : customMeters(patch.meters, old.meters, Date.now());
  } else if (moved) {
    next.meters = base;
  }
  if (moved) { next.lastError = null; next.lastFetchedAt = null; }   // a reading belongs to the account it came from
  return view(store.update(id, next));
}

export async function remove(id: string): Promise<void> {
  servicesStore().remove(id);
  try { await setToken(id, null); } catch (e) { log.warn("usage", "A removed service's token could not be deleted.", e instanceof Error ? e.message : String(e)); }
}

export function open(id: string): void {
  const rec = servicesStore().get(id);
  if (!rec) throw new Error("Not found");
  if (rec.url === null || !openExternalHttps(rec.url)) throw new Error("This service has no link to open.");
}

/** null removes the token. The record changes nothing, so the page is told through a fresh list. */
export async function setServiceToken(id: string, token: string | null): Promise<void> {
  const rec = servicesStore().get(id);
  if (!rec) throw new Error("Not found");
  if (token !== null && !isLiveProvider(rec.provider)) throw new Error("A custom service has no live usage, so it needs no token.");
  await setToken(id, token);
  emit("usage:changed", listViews());
}
