// Settings > Projects > Serial codes (pure): one row per category in use, and the edits to the override map.
import { autoCode, categoryCode, categoryKey, codeCollisions, isCategoryCode } from "../../shared/projects/serial";

export const UNCATEGORISED = "Uncategorised";

export interface SerialCodeRow {
  /** `categoryKey` of the category; "" for projects without one. */
  key: string;
  label: string;
  /** The category as first spelled, "" for none; what `autoCode` and `categoryCode` take. */
  category: string;
  auto: string;
  /** The stored override, "" when none. */
  override: string;
  /** The code in force. */
  code: string;
  projects: number;
}

/** One row per distinct category (first spelling kept), A to Z without regard to case, Uncategorised last. */
export function serialCodeRows(projects: { category: string }[], codes: Record<string, string>): SerialCodeRow[] {
  const byKey = new Map<string, SerialCodeRow>();
  for (const p of projects) {
    const category = p.category.trim();
    const key = categoryKey(category);
    const seen = byKey.get(key);
    if (seen) { seen.projects++; continue; }
    byKey.set(key, {
      key, category, label: category || UNCATEGORISED, auto: autoCode(category),
      override: Object.hasOwn(codes, key) ? codes[key] : "", code: categoryCode(category, codes), projects: 1,
    });
  }
  return [...byKey.values()].sort((a, b) => {
    if (!a.key !== !b.key) return a.key ? -1 : 1;
    return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
  });
}

export function draftProblem(text: string): string | null {
  const t = text.trim();
  return t === "" || isCategoryCode(t.toUpperCase()) ? null : "Use 2 or 3 letters or digits.";
}

/** The override map after the owner typed `text` for a category. Blank, or the automatic code, removes the override. */
export function applyCode(codes: Record<string, string>, key: string, text: string, auto = ""): Record<string, string> {
  const t = text.trim().toUpperCase();
  const has = Object.hasOwn(codes, key);
  if (t === "" || t === auto) {
    if (!has) return codes;
    const { [key]: _gone, ...rest } = codes;
    return rest;
  }
  if (!isCategoryCode(t) || (has && codes[key] === t)) return codes;
  return { ...codes, [key]: t };
}

/** One sentence per code that two or more categories share. */
export function collisionText(rows: SerialCodeRow[]): string[] {
  const codes: Record<string, string> = {};
  for (const r of rows) if (r.override) codes[r.key] = r.override;
  const label = new Map(rows.map((r) => [r.category, r.label]));
  return codeCollisions(rows.map((r) => r.category), codes).map(({ code, categories }) => {
    const names = categories.map((c) => label.get(c) ?? c);
    const list = names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return `${code} is used by ${list}.`;
  });
}
