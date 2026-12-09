// Project serial numbers and category codes (pure). A project's serial reads `DT-0023`: a code from its
// category and a number that is unique across the whole collection and never reused.
import { isObject } from "../collections/heal";

export const SERIAL_MAX = 9999;
export const CATEGORY_CODES_MAX = 200;
const CATEGORY_KEY_MAX = 48;
const GENERIC_WORDS = new Set(["project", "projects"]);

/** `DT-0023`. */
export function formatSerial(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

const stripAccents = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "");

/** The key an override is stored under: trimmed, lower case, accents stripped. */
export function categoryKey(category: string): string {
  return stripAccents(category.trim()).toLowerCase();
}

/** 2 or 3 characters, A-Z and 0-9. */
export const isCategoryCode = (x: unknown): x is string => typeof x === "string" && /^[A-Z0-9]{2,3}$/.test(x);

/**
 * The code a category gets without an override. Words split on non-alphanumerics and camelCase; the
 * generic words "project" and "projects" are dropped (if nothing else is left they are used after all, so
 * "projects" gives PR). Two or more words: the first letters of the first two. One word: its first two
 * characters (a one-character word is padded with X). No alphanumerics at all (or an empty category): XX.
 */
export function autoCode(category: string): string {
  const all = stripAccents(category)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const kept = all.filter((w) => !GENERIC_WORDS.has(w.toLowerCase()));
  const words = kept.length > 0 ? kept : all;
  if (words.length === 0) return "XX";
  const code = words.length >= 2 ? words[0][0] + words[1][0] : (words[0] + "X").slice(0, 2);
  return code.toUpperCase();
}

/** Owner overrides: a map of at most 200 entries, key = `categoryKey`, value passing `isCategoryCode`. Bad entries are dropped. */
export function healCategoryCodes(x: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isObject(x)) return out;
  let count = 0;
  for (const [rawKey, rawValue] of Object.entries(x)) {
    if (count >= CATEGORY_CODES_MAX) break;
    const key = categoryKey(rawKey);
    if (!key || key.length > CATEGORY_KEY_MAX || key === "__proto__") continue;
    const value = typeof rawValue === "string" ? rawValue.trim().toUpperCase() : "";
    if (!isCategoryCode(value)) continue;
    if (!Object.hasOwn(out, key)) count++;
    Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** The override for the category if one is set, else `autoCode`. */
export function categoryCode(category: string, codes: Record<string, string>): string {
  const key = categoryKey(category);
  return Object.hasOwn(codes, key) ? codes[key] : autoCode(category);
}

const validNo = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= SERIAL_MAX;

/**
 * Collection-wide pass. A valid `serialNo` is kept the first time it appears; a later duplicate becomes null.
 * Nulls then get max + 1, max + 2, ... in (createdAt, list index) order. When the next number would pass
 * `SERIAL_MAX` the item stays null. Hidden tombstones are items like any other, so numbers are never reused.
 * Returns new objects only for changed items, and the same array when nothing changed. Never mutates.
 */
export function assignSerials<T extends { serialNo: number | null; createdAt: number }>(items: T[]): T[] {
  const seen = new Set<number>();
  const next: (number | null)[] = items.map((item) => {
    if (validNo(item.serialNo) && !seen.has(item.serialNo)) {
      seen.add(item.serialNo);
      return item.serialNo;
    }
    return null;
  });
  let max = 0;
  for (const n of seen) if (n > max) max = n;
  const order = items.map((_, i) => i).filter((i) => next[i] === null)
    .sort((a, b) => items[a].createdAt - items[b].createdAt || a - b);
  for (const i of order) {
    if (max >= SERIAL_MAX) break;
    next[i] = ++max;
  }
  if (items.every((item, i) => item.serialNo === next[i])) return items;
  return items.map((item, i) => (item.serialNo === next[i] ? item : { ...item, serialNo: next[i] }));
}

/** Codes shared by two or more distinct categories (by `categoryKey`; first spelling kept), sorted by code. */
export function codeCollisions(categories: readonly string[], codes: Record<string, string>): { code: string; categories: string[] }[] {
  const distinct = new Map<string, string>();
  for (const c of categories) if (!distinct.has(categoryKey(c))) distinct.set(categoryKey(c), c);
  const groups = new Map<string, string[]>();
  for (const c of distinct.values()) {
    const code = categoryCode(c, codes);
    groups.set(code, [...(groups.get(code) ?? []), c]);
  }
  return [...groups].filter(([, cs]) => cs.length > 1).map(([code, cs]) => ({ code, categories: cs }))
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
}
