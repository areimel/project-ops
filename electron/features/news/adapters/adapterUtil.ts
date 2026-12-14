// Small helpers the rss and json adapters share (and the api and scrape ones may import). Pure.

/** The longest any one field gets before it flows on; newsCore cuts to its own, smaller limits. */
export const FIELD_MAX = 4000;

/** `x` as a string cut to `max` characters; anything that is not text or a number is "". */
export function cut(x: unknown, max: number = FIELD_MAX): string {
  const s = typeof x === "string" ? x : typeof x === "number" && Number.isFinite(x) ? String(x) : "";
  return s.length > max ? s.slice(0, max) : s;
}

/** An absolute http(s) address for `href` (relative ones resolve against `base`), or null. */
export function resolveLink(href: unknown, base: string): string | null {
  if (typeof href !== "string") return null;
  const t = href.trim();
  if (!t || t.length > 2048) return null;
  try {
    const u = new URL(t, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Milliseconds since the epoch for a date string, or null. */
export function parseDate(x: unknown): number | null {
  if (typeof x !== "string") return null;
  const t = x.trim();
  if (!t || t.length > 100) return null;
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? ms : null;
}
