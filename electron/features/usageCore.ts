// Pure part of the usage fetch (no electron): request builders, response parsers, error text, the URL allowlist
// and the schedule decisions. Everything here is tested in tests/main/usageCore.test.ts.
import { USAGE_HOSTS, type AccountKind, type Meter } from "../../shared/usage/services";

export interface UsageRequest {
  url: string;
  method: "GET" | "POST";
  headers: Record<string, string>;   // never carries the token; main adds Authorization
  body?: string;
}

export const MAX_BODY_BYTES = 1_000_000;
export const FETCH_TIMEOUT_MS = 15_000;
export const FIRST_RUN_DELAY_MS = 60_000;
export const CHECK_INTERVAL_MS = 15 * 60_000;
const HOUR_MS = 3_600_000;

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const CF_TAG = /^[0-9a-f]{32}$/;

export function githubRequest(account: string, kind: AccountKind, now: number): UsageRequest {
  if (!LOGIN.test(account)) throw new Error("That does not look like a GitHub login or organization.");
  const d = new Date(now);
  const base = kind === "org" ? "organizations" : "users";
  const url = `https://api.github.com/${base}/${encodeURIComponent(account)}/settings/billing/usage` +
    `?year=${d.getUTCFullYear()}&month=${d.getUTCMonth() + 1}`;
  return {
    url, method: "GET",
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "project-ops" },
  };
}

const obj = (x: unknown): Record<string, unknown> | null => (typeof x === "object" && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : null);
const lower = (x: unknown): string => (typeof x === "string" ? x.toLowerCase() : "");

/** Actions minutes used in the current UTC month. */
export function parseGithubUsage(json: unknown, now: number): number {
  const items = obj(json)?.usageItems;
  if (!Array.isArray(items)) throw new Error("GitHub sent an answer this app does not understand.");
  const d = new Date(now);
  let total = 0;
  for (const raw of items as unknown[]) {
    const item = obj(raw);
    if (!item || lower(item.product) !== "actions" || lower(item.unitType) !== "minutes") continue;
    if (typeof item.quantity !== "number" || !Number.isFinite(item.quantity) || item.quantity < 0) continue;
    if (typeof item.date === "string") {
      const t = new Date(item.date);
      if (Number.isNaN(t.getTime()) || t.getUTCFullYear() !== d.getUTCFullYear() || t.getUTCMonth() !== d.getUTCMonth()) continue;
    }
    total += item.quantity;
  }
  return Math.round(total * 100) / 100;
}

const CF_QUERY = "query($tag: string!, $start: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $tag}) { " +
  "workersInvocationsAdaptive(limit: 10000, filter: {datetime_geq: $start, datetime_leq: $end}) { sum { requests } } } } }";

/** Workers requests from the start of the current UTC day to now. */
export function cloudflareRequest(accountTag: string, now: number): UsageRequest {
  if (!CF_TAG.test(accountTag)) throw new Error("A Cloudflare account id is 32 characters of 0-9 and a-f.");
  const d = new Date(now);
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
  return {
    url: "https://api.cloudflare.com/client/v4/graphql", method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "project-ops" },
    body: JSON.stringify({ query: CF_QUERY, variables: { tag: accountTag, start, end: d.toISOString() } }),
  };
}

export function parseCloudflareUsage(json: unknown): number {
  const root = obj(json);
  if (!root) throw new Error("Cloudflare sent an answer this app does not understand.");
  if (Array.isArray(root.errors) && root.errors.length > 0) {
    const first = obj(root.errors[0]);
    const msg = typeof first?.message === "string" ? first.message.replace(/\s+/g, " ").trim().slice(0, 150) : "";
    throw new Error(msg ? `Cloudflare said: ${msg}` : "Cloudflare refused the request.");
  }
  const accounts = obj(obj(root.data)?.viewer)?.accounts;
  if (!Array.isArray(accounts) || accounts.length === 0) throw new Error("Account not found.");
  let total = 0;
  for (const acc of accounts as unknown[]) {
    const rows = obj(acc)?.workersInvocationsAdaptive;
    if (!Array.isArray(rows)) continue;
    for (const row of rows as unknown[]) {
      const n = obj(obj(row)?.sum)?.requests;
      if (typeof n === "number" && Number.isFinite(n) && n >= 0) total += n;
    }
  }
  return total;
}

export function httpErrorText(provider: string, status: number): string {
  if (status === 401 || status === 403) return "Token rejected: check it has the right permissions.";
  if (status === 404) return "Account not found.";
  if (status === 429) return "Rate limited; try again later.";
  if (status >= 500) return `${provider} is not answering right now.`;
  return `Request failed (HTTP ${status}).`;
}

/** https, one of USAGE_HOSTS exactly, no credentials, the default port. */
export function isAllowedUrl(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  return u.protocol === "https:" && (USAGE_HOSTS as readonly string[]).includes(u.hostname) &&
    u.username === "" && u.password === "" && u.port === "";
}

/** The meters with `key` set to a fresh reading; other meters untouched. */
export function applyReading(meters: readonly Meter[], key: string, used: number, now: number): Meter[] {
  return meters.map((m) => (m.key === key ? { ...m, used, fetchedAt: now } : { ...m }));
}

/** When the next scheduled run is due; null when off. Never in the past. */
export function nextRunAt(lastRunAt: number | null, hours: number, now: number): number | null {
  if (!(hours > 0)) return null;
  if (lastRunAt === null) return now + FIRST_RUN_DELAY_MS;
  return Math.max(now, lastRunAt + hours * HOUR_MS);
}

/** A scheduler tick runs when the refresh is on and the interval since the last run has passed. */
export function isRunDue(lastRunAt: number | null, hours: number, now: number): boolean {
  if (!(hours > 0)) return false;
  return lastRunAt === null || now >= lastRunAt + hours * HOUR_MS;
}
