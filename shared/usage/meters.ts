// When a usage meter counts as near or over its limit: one rule for the Resources screen and the chat's lookups.
import type { Meter } from "./services";

export const WARN_AT = 0.8;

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
