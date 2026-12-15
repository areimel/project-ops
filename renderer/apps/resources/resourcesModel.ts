// What the Resources screen shows: meter levels, reset and renewal times, the plate's readouts. Pure: no React,
// no DOM, and nothing reads the clock (`now` is a parameter).
import type { IconName } from "../../components/common/Icon";
import type { Meter, MeterPeriod, ServiceView } from "../../../shared/usage/services";
import { plural } from "../../utils/plural";
import { timeAgo } from "../../utils/timeAgo";

export const RESOURCES_APP_ID = "resources";
export const WARN_AT = 0.8;
export const RENEWAL_SOON_DAYS = 30;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NBSP = " ";

// ---- meters

export type MeterLevel = "none" | "ok" | "warn" | "over";

/** none = no limit or nothing used yet; warn from 80 % of the limit, over from 100 %. */
export function meterLevel(m: Pick<Meter, "used" | "limit">): MeterLevel {
  if (m.used === null || m.limit === null || m.limit <= 0) return "none";
  const ratio = m.used / m.limit;
  return ratio >= 1 ? "over" : ratio >= WARN_AT ? "warn" : "ok";
}

/** Whole percent used (over 100 when over the limit); null without a limit or a value. */
export function meterPercent(m: Pick<Meter, "used" | "limit">): number | null {
  if (m.used === null || m.limit === null || m.limit <= 0) return null;
  return Math.round((m.used / m.limit) * 100);
}

/** The bar's fill, 0 to 1. */
export const meterFill = (m: Pick<Meter, "used" | "limit">): number => Math.min(1, Math.max(0, (meterPercent(m) ?? 0) / 100));

/** The status tone of a level (`.tone-*`), or undefined for none and ok. */
export const levelTone = (level: MeterLevel): "accent" | "danger" | undefined =>
  level === "over" ? "danger" : level === "warn" ? "accent" : undefined;

const RANK: Record<MeterLevel, number> = { over: 0, warn: 1, ok: 2, none: 3 };

/** The worst level among a service's meters. */
export function serviceLevel(s: Pick<ServiceView, "meters">): MeterLevel {
  let worst: MeterLevel = "none";
  for (const m of s.meters) { const l = meterLevel(m); if (RANK[l] < RANK[worst]) worst = l; }
  return worst;
}

const trim = (n: number): string => String(Math.round(n * 10) / 10);

/** "1 640 min", "12.3 k req", "2.5 GB"; compact (k, M) from 10 000. A unit of "" gives the bare number. */
export function formatAmount(n: number, unit: string): string {
  let num: string;
  if (n >= 1_000_000) num = `${trim(n / 1_000_000)}${NBSP}M`;
  else if (n >= 10_000) num = `${trim(n / 1000)}${NBSP}k`;
  else if (n >= 1000) num = String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, NBSP);
  else num = trim(n);
  return unit === "" ? num : `${num}${NBSP}${unit}`;
}

/** "1 640 / 2 000 min"; a dash for a value that is missing. */
export function meterAmounts(m: Pick<Meter, "used" | "limit" | "unit">): string {
  const used = m.used === null ? "–" : formatAmount(m.used, "");
  if (m.limit === null) return m.used === null ? "–" : formatAmount(m.used, m.unit);
  return `${used} / ${formatAmount(m.limit, m.unit)}`;
}

/** Milliseconds until the period resets (UTC: a day at 00:00, a month on the 1st); null for a period that never does. */
export function resetsIn(period: MeterPeriod, now: number): number | null {
  const d = new Date(now);
  if (period === "day") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now;
  if (period === "month") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - now;
  return null;
}

/** "resets in 23 d", "resets in 5 h"; null when it never resets. Over a day and a half counts in days. */
export function resetLabel(period: MeterPeriod, now: number): string | null {
  const ms = resetsIn(period, now);
  if (ms === null) return null;
  if (ms >= 1.5 * DAY) return `resets in ${Math.ceil(ms / DAY)} d`;
  const h = Math.ceil(ms / HOUR);
  return h <= 1 ? "resets in under 1 h" : `resets in ${h} h`;
}

/** "Updated 5 min ago"; "Not fetched yet" for null. */
export function freshnessLabel(lastFetchedAt: number | null, now: number): string {
  return lastFetchedAt === null ? "Not fetched yet" : `Updated ${timeAgo(lastFetchedAt, now)}`;
}

// ---- renewals

/** Whole days from today's local calendar date to a `YYYY-MM-DD` date (negative once past); null for no date. */
export function renewalCountdown(renewal: string | null, now: number): number | null {
  if (renewal === null || !/^\d{4}-\d{2}-\d{2}$/.test(renewal)) return null;
  const at = Date.parse(`${renewal}T00:00:00Z`);
  if (!Number.isFinite(at)) return null;
  const d = new Date(now);
  return Math.round((at - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / DAY);
}

/** "T-12", "Today", "T+3" (the dashboard's launch codes). */
export const renewalCode = (days: number): string => (days === 0 ? "Today" : days > 0 ? `T-${days}` : `T+${-days}`);

export interface RenewalRow { id: string; name: string; plan: string; date: string; days: number; overdue: boolean }

/** Services with a renewal date, soonest first. A date already past shows (overdue) for 30 days, then drops off. */
export function renewalRows(services: readonly ServiceView[], now: number): RenewalRow[] {
  const rows: RenewalRow[] = [];
  for (const s of services) {
    const days = renewalCountdown(s.renewal, now);
    if (days === null || days < -RENEWAL_SOON_DAYS) continue;
    rows.push({ id: s.id, name: s.name, plan: s.plan, date: s.renewal as string, days, overdue: days < 0 });
  }
  return rows.sort((a, b) => a.days - b.days || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

// ---- the plate

export interface PlateCounts { services: number; nearLimit: number; over: number; renewalsSoon: number }

/** Services with a meter near (warn) or past (over) its limit, counted by their worst meter; renewals today to 30 days out. */
export function plateReadouts(services: readonly ServiceView[], now: number): PlateCounts {
  let nearLimit = 0, over = 0, renewalsSoon = 0;
  for (const s of services) {
    const level = serviceLevel(s);
    if (level === "over") over++;
    else if (level === "warn") nearLimit++;
    const days = renewalCountdown(s.renewal, now);
    if (days !== null && days >= 0 && days <= RENEWAL_SOON_DAYS) renewalsSoon++;
  }
  return { services: services.length, nearLimit, over, renewalsSoon };
}

/** Over first, then near the limit, then by name. */
export function sortServices(services: readonly ServiceView[]): ServiceView[] {
  return [...services].sort((a, b) =>
    RANK[serviceLevel(a)] - RANK[serviceLevel(b)] || a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
}

/** The title block's text: what needs a look, else the service count. */
export function titleCount(counts: PlateCounts): string | undefined {
  if (counts.over + counts.nearLimit > 0) return `${plural(counts.over + counts.nearLimit, "service", "services")} near a limit`;
  return counts.services > 0 ? plural(counts.services, "service", "services") : undefined;
}

/** A refresh's "next at" for the plate: "in 5 h", "soon", or "off". */
export function nextRefreshLabel(nextRunAt: number | null, now: number): string {
  if (nextRunAt === null) return "off";
  const min = Math.round((nextRunAt - now) / 60_000);
  if (min <= 1) return "soon";
  if (min < 90) return `in ${min} min`;
  return `in ${Math.round(min / 60)} h`;
}

const PROVIDER_ICONS: Record<ServiceView["provider"], IconName> = { github: "github", cloudflare: "cloud", custom: "server" };

/** The mark beside a service's provider badge. */
export const providerIcon = (provider: ServiceView["provider"]): IconName => PROVIDER_ICONS[provider];
