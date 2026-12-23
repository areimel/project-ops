// The shapes asked of the model (zod, for objectWith) and the tidying of what small models really send. Each schema
// advertises the plain shape and first runs the tidying: a bare array, numbers as strings, another case, a lone
// object. An entry that cannot be used is dropped, so one bad entry does not cost the batch; a reply with nothing
// usable is passed on as it is, so the schema refuses it and objectWith tries once more.
// No minimum or maximum in the schemas: some providers refuse those keywords. The core clamps.
import * as z from "zod";
import { NEWS_IMPORTANCE, type NewsImportance } from "../../../../../shared/ai/newsAgent";
import { isObject } from "../../../../../shared/collections/heal";

export interface TriageVerdict { key: number; reason: string; relevance: number; importance: NewsImportance; summary: string }
export interface TriageResult { items: TriageVerdict[] }
export interface ReportDraftEntry { key: number; headline: string; summary: string }
export interface ReportDraft { overview: string; sections: { title: string; entries: ReportDraftEntry[] }[] }

const str = (x: unknown): string => (typeof x === "string" ? x : "");

/** 3, "3", "[3]", "#3" or "item 3"; null for anything else. */
function toKey(x: unknown): number | null {
  const n = typeof x === "number" ? x : Number(/^\D{0,6}(\d{1,4})\D?$/.exec(str(x).trim())?.[1] ?? NaN);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** 85, "85", "85%" or "85/100"; a fraction such as 0.85 is read as 85. */
function toScore(x: unknown): number | null {
  const n = typeof x === "number" ? x : Number(/^\s*(-?\d+(?:\.\d+)?)\s*(?:%|\/\s*100)?\s*$/.exec(str(x))?.[1] ?? NaN);
  if (!Number.isFinite(n)) return null;
  return n > 0 && n < 1 ? n * 100 : n;
}

/** The list in a reply: the reply itself, its named list, its only list, or the reply as the one entry. */
function listIn(raw: unknown, name: string): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (!isObject(raw)) return null;
  if (Array.isArray(raw[name])) return raw[name];
  const lists = Object.values(raw).filter(Array.isArray);
  if (lists.length === 1) return lists[0]!;
  return "key" in raw ? [raw] : null;
}

function toVerdict(raw: unknown): TriageVerdict | null {
  if (!isObject(raw)) return null;
  const key = toKey(raw.key);
  const relevance = toScore(raw.relevance);
  const importance = NEWS_IMPORTANCE.find((v) => v === str(raw.importance).trim().toLowerCase());
  if (key === null || relevance === null || !importance) return null;
  return { key, reason: str(raw.reason), relevance, importance, summary: str(raw.summary) };
}

/** The usable verdicts in a triage reply; null when it holds none. */
export function tidyTriage(raw: unknown): TriageResult | null {
  const items = (listIn(raw, "items") ?? []).map(toVerdict).filter((v) => v !== null);
  return items.length > 0 ? { items } : null;
}

function toEntries(raw: unknown): ReportDraftEntry[] {
  return (listIn(raw, "entries") ?? []).flatMap((e) => {
    const key = isObject(e) ? toKey(e.key) : null;
    return isObject(e) && key !== null ? [{ key, headline: str(e.headline), summary: str(e.summary) }] : [];
  });
}

/** The usable part of a report reply; null when no entry can be used. Entries without a section get the title "". */
export function tidyReport(raw: unknown): ReportDraft | null {
  const overview = isObject(raw) ? str(raw.overview) : "";
  const list = listIn(raw, "sections") ?? [];
  const sections = list.some((s) => isObject(s) && "key" in s)
    ? [{ title: "", entries: toEntries(list) }]
    : list.flatMap((s) => (isObject(s) ? [{ title: str(s.title), entries: toEntries(s) }] : []));
  const used = sections.filter((s) => s.entries.length > 0);
  return used.length > 0 ? { overview, sections: used } : null;
}

export const triageSchema = z.preprocess((raw) => tidyTriage(raw) ?? raw, z.object({
  items: z.array(z.object({
    key: z.number().describe("the item's number"),
    // Before the scores on purpose: a small model scores better after it has named the match.
    reason: z.string().describe("one line: the matching stack entry, service or interest, or that there is none"),
    relevance: z.number().describe("0 to 100: fit to this owner"),
    importance: z.enum(NEWS_IMPORTANCE),
    summary: z.string().describe("one or two plain sentences"),
  })),
}));

export const reportSchema = z.preprocess((raw) => tidyReport(raw) ?? raw, z.object({
  overview: z.string().describe("the lead: 2 to 4 sentences"),
  sections: z.array(z.object({
    title: z.string().describe("one of the fixed section titles"),
    entries: z.array(z.object({
      key: z.number().describe("the item's number"),
      headline: z.string(),
      summary: z.string().describe("1 to 3 sentences"),
    })),
  })),
}));
