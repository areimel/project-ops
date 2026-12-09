// The owner's services on the Resources screen: one record per hosted tool or account, with usage meters.
// Main-only collection; the page edits one through a healed ServicePatch and never sees a token.
// Live meters (github, cloudflare) are filled by main from the provider's API; custom meters are typed in.
import type { CollectionSpec, RecordBase } from "../collections/base";
import { isObject, isoDate, line, oneOf, text, timestamp } from "../collections/heal";
import { healLink } from "../projects/record";

export const SERVICE_LIMITS = {
  max: 50, name: 60, account: 100, plan: 40, notes: 2000, error: 200,
  meters: 8, meterKey: 32, meterLabel: 40, meterUnit: 16,
  token: 512,
} as const;

export const SERVICE_PROVIDERS = ["github", "cloudflare", "custom"] as const;
export type ServiceProvider = (typeof SERVICE_PROVIDERS)[number];
export const PROVIDER_LABELS: Record<ServiceProvider, string> = { github: "GitHub", cloudflare: "Cloudflare", custom: "Custom" };
/** Providers whose meters main fetches; they need a token. */
export const LIVE_PROVIDERS: readonly ServiceProvider[] = ["github", "cloudflare"];
export const isLiveProvider = (p: ServiceProvider): boolean => LIVE_PROVIDERS.includes(p);

export const ACCOUNT_KINDS = ["user", "org"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** The period a meter counts over, in UTC; `none` never resets (a quota such as storage). */
export const METER_PERIODS = ["day", "month", "none"] as const;
export type MeterPeriod = (typeof METER_PERIODS)[number];

export interface Meter {
  key: string;              // [a-z0-9-], unique within the service; live keys come from PROVIDER_METERS
  label: string;
  unit: string;             // "min", "req", "GB", ...; "" = a plain count
  period: MeterPeriod;
  used: number | null;      // null = never fetched / not entered
  limit: number | null;     // null = no limit known (no bar, no flag)
  source: "live" | "manual";
  fetchedAt: number | null; // ms; main sets it for live meters, the page for manual edits is ignored
}

export interface ServiceFields {
  name: string;               // never empty
  provider: ServiceProvider;  // fixed after create
  account: string;            // github login or org, cloudflare account id; "" for custom
  accountKind: AccountKind;   // github only; "user" otherwise
  url: string | null;         // the provider's dashboard, https only (healLink)
  plan: string;               // "Free", "Pro", ...
  renewal: string | null;     // YYYY-MM-DD, the next renewal or billing date
  notes: string;              // plain text, unencrypted: no secrets
  meters: Meter[];
  lastError: string | null;   // owner-readable, main-written after a failed fetch; null after a good one
  lastFetchedAt: number | null;
}

export type ServiceRecord = RecordBase & ServiceFields;
export interface ServiceView extends ServiceFields { id: string; createdAt: number; updatedAt: number; hasToken: boolean }

/** What the page may send: never lastError, lastFetchedAt, or a live meter's used/fetchedAt (main ignores those). */
export type ServicePatch = Partial<Omit<ServiceFields, "lastError" | "lastFetchedAt">>;

/** The meters a live provider has, with the Free-plan limit as the default. */
export const PROVIDER_METERS: Record<"github" | "cloudflare", readonly Meter[]> = {
  github: [{ key: "actions-minutes", label: "Actions minutes", unit: "min", period: "month", used: null, limit: 2000, source: "live", fetchedAt: null }],
  cloudflare: [{ key: "workers-requests", label: "Workers requests", unit: "req", period: "day", used: null, limit: 100000, source: "live", fetchedAt: null }],
};

/** Host names main may call. Nothing else is ever fetched. */
export const USAGE_HOSTS = ["api.github.com", "api.cloudflare.com"] as const;

/** Usage refresh state pushed on `usage:refresh-state`. */
export interface UsageRefreshState { running: boolean; lastRunAt: number | null; nextRunAt: number | null }

export const SERVICE_MESSAGES = {
  name: "Enter a name.",
  url: "Enter an https link, such as https://example.com.",
  account: "Enter the account (a GitHub login or organization, or a Cloudflare account id).",
  renewal: "Enter a date, or leave it empty.",
  full: `You can keep at most ${SERVICE_LIMITS.max} services.`,
  token: "That does not look like an API token.",
  keyring: "No system keyring found; live usage needs one to store the token safely.",
} as const;

const KEY = /^[a-z0-9][a-z0-9-]{0,31}$/;
const TOKEN = /^[A-Za-z0-9_\-.]{8,512}$/;
/** A token's shape only (the provider decides if it is valid). */
export const isTokenShape = (x: unknown): x is string => typeof x === "string" && TOKEN.test(x);

const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);

/** One meter, or null when its key or label is unusable. */
export function healMeter(raw: unknown): Meter | null {
  if (!isObject(raw)) return null;
  const key = typeof raw.key === "string" && KEY.test(raw.key) ? raw.key : "";
  const label = line(raw.label, SERVICE_LIMITS.meterLabel);
  if (key === "" || label === "") return null;
  const limit = num(raw.limit);
  return {
    key, label,
    unit: line(raw.unit, SERVICE_LIMITS.meterUnit),
    period: oneOf(raw.period, METER_PERIODS, "month"),
    used: num(raw.used),
    limit: limit === 0 ? null : limit,
    source: raw.source === "live" ? "live" : "manual",
    fetchedAt: timestamp(raw.fetchedAt),
  };
}

/** Meters through healMeter, duplicate keys dropped (first kept), at most SERVICE_LIMITS.meters. */
export function healMeters(x: unknown): Meter[] {
  const out: Meter[] = [];
  if (!Array.isArray(x)) return out;
  const seen = new Set<string>();
  for (const item of x as unknown[]) {
    if (out.length >= SERVICE_LIMITS.meters) break;
    const m = healMeter(item);
    if (m === null || seen.has(m.key)) continue;
    seen.add(m.key); out.push(m);
  }
  return out;
}

/**
 * A live provider always has exactly its PROVIDER_METERS (keys, labels, units, periods fixed), keeping the stored
 * limit, used and fetchedAt of a matching key; a custom service keeps its own meters, all manual.
 */
export function normalizeMeters(provider: ServiceProvider, meters: readonly Meter[]): Meter[] {
  if (provider === "custom") return meters.map((m) => ({ ...m, source: "manual" as const }));
  return PROVIDER_METERS[provider].map((preset) => {
    const have = meters.find((m) => m.key === preset.key);
    return have ? { ...preset, used: have.used, limit: have.limit, fetchedAt: have.fetchedAt } : { ...preset };
  });
}

/** A stored record's fields; null when the name is empty. */
export function healService(raw: unknown): ServiceFields | null {
  if (!isObject(raw)) return null;
  const name = line(raw.name, SERVICE_LIMITS.name);
  if (name === "") return null;
  const provider = oneOf(raw.provider, SERVICE_PROVIDERS, "custom");
  const err = line(raw.lastError, SERVICE_LIMITS.error);
  return {
    name, provider,
    account: provider === "custom" ? "" : line(raw.account, SERVICE_LIMITS.account),
    accountKind: provider === "github" ? oneOf(raw.accountKind, ACCOUNT_KINDS, "user") : "user",
    url: healLink(raw.url),
    plan: line(raw.plan, SERVICE_LIMITS.plan),
    renewal: isoDate(raw.renewal),
    notes: text(raw.notes, SERVICE_LIMITS.notes),
    meters: normalizeMeters(provider, healMeters(raw.meters)),
    lastError: err === "" ? null : err,
    lastFetchedAt: timestamp(raw.lastFetchedAt),
  };
}

/**
 * Keeps only page-editable keys with valid values; an invalid value drops that key. `provider` is kept here and
 * honoured only by create. url and renewal: null or "" clears. meters: an array through healMeters (main then
 * keeps live meters' used/fetchedAt from the stored record).
 */
export function healServicePatch(raw: unknown): ServicePatch {
  const out: ServicePatch = {};
  if (!isObject(raw)) return out;
  const name = line(raw.name, SERVICE_LIMITS.name);
  if (name !== "") out.name = name;
  if ((SERVICE_PROVIDERS as readonly unknown[]).includes(raw.provider)) out.provider = raw.provider as ServiceProvider;
  if (typeof raw.account === "string") out.account = line(raw.account, SERVICE_LIMITS.account);
  if ((ACCOUNT_KINDS as readonly unknown[]).includes(raw.accountKind)) out.accountKind = raw.accountKind as AccountKind;
  if (raw.url === null || raw.url === "") out.url = null;
  else { const u = healLink(raw.url); if (u !== null) out.url = u; }
  if (typeof raw.plan === "string") out.plan = line(raw.plan, SERVICE_LIMITS.plan);
  if (raw.renewal === null || raw.renewal === "") out.renewal = null;
  else { const d = isoDate(raw.renewal); if (d !== null) out.renewal = d; }
  if (typeof raw.notes === "string") out.notes = text(raw.notes, SERVICE_LIMITS.notes);
  if (Array.isArray(raw.meters)) out.meters = healMeters(raw.meters);
  return out;
}

/**
 * Why a raw patch cannot be saved, in the owner's words, or null. A key that was sent but did not survive
 * healing is an error; with `requireAll` (a new service) a missing name is one too, and a live provider needs an account.
 */
export function servicePatchProblem(raw: unknown, requireAll: boolean): string | null {
  const sent = isObject(raw) ? raw : {};
  const patch = healServicePatch(raw);
  const has = (k: string) => Object.hasOwn(sent, k);
  if (patch.name === undefined && (requireAll || has("name"))) return SERVICE_MESSAGES.name;
  if (has("url") && patch.url === undefined) return SERVICE_MESSAGES.url;
  if (has("renewal") && patch.renewal === undefined) return SERVICE_MESSAGES.renewal;
  const provider = patch.provider ?? "custom";
  if (requireAll && isLiveProvider(provider) && !patch.account) return SERVICE_MESSAGES.account;
  return null;
}

/** Only main opens it (openCollection(serviceSpec)). */
export const serviceSpec: CollectionSpec<ServiceFields> = {
  name: "services", version: 1, max: SERVICE_LIMITS.max, heal: healService,
};

export function toServiceView(record: ServiceRecord, hasToken: boolean): ServiceView {
  return {
    id: record.id, createdAt: record.createdAt, updatedAt: record.updatedAt,
    name: record.name, provider: record.provider, account: record.account, accountKind: record.accountKind,
    url: record.url, plan: record.plan, renewal: record.renewal, notes: record.notes,
    meters: record.meters.map((m) => ({ ...m })),
    lastError: record.lastError, lastFetchedAt: record.lastFetchedAt, hasToken,
  };
}
