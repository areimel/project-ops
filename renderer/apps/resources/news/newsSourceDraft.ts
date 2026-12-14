// The news source dialog's form state and the patch it sends. Requirements match newsSourcePatchProblem, so a form
// that passes draftErrors is never refused for its own sake.
import { line } from "../../../../shared/collections/heal";
import {
  healNewsUrl, NEWS_LIMITS, NEWS_MESSAGES,
  type NewsApi, type NewsSourceItemKind, type NewsSourceKind, type NewsSourcePatch, type NewsSourceView,
} from "../../../../shared/news/sources";

export interface NewsSourceDraft {
  name: string; kind: NewsSourceKind; url: string; enabled: boolean; itemKind: NewsSourceItemKind; api: NewsApi | "";
  itemsAt: string; titleAt: string; linkAt: string; dateAt: string; summaryAt: string;
}

export type DraftField = keyof NewsSourceDraft;

export function emptyDraft(kind: NewsSourceKind = "rss"): NewsSourceDraft {
  return {
    name: "", kind, url: "", enabled: true, itemKind: "auto", api: kind === "api" ? "statuspage" : "",
    itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "",
  };
}

export const draftOf = (s: NewsSourceView): NewsSourceDraft => ({
  name: s.name, kind: s.kind, url: s.url, enabled: s.enabled, itemKind: s.itemKind, api: s.api,
  itemsAt: s.itemsAt, titleAt: s.titleAt, linkAt: s.linkAt, dateAt: s.dateAt, summaryAt: s.summaryAt,
});

/** Switching kind on a new source: what the old kind owned is cleared; the name, address and choices stay. */
export const withKind = (d: NewsSourceDraft, kind: NewsSourceKind): NewsSourceDraft =>
  ({ ...emptyDraft(kind), name: d.name, url: d.url, enabled: d.enabled, itemKind: d.itemKind });

export interface FieldSpec { key: "itemsAt" | "titleAt" | "linkAt" | "dateAt" | "summaryAt"; label: string; hint: string; required: boolean }

const SCRAPE_FIELDS: FieldSpec[] = [
  { key: "itemsAt", label: "Item selector", hint: "A CSS selector that matches each news item, such as article or .post.", required: true },
  { key: "titleAt", label: "Title selector", hint: "Inside an item. Empty uses the first heading.", required: false },
  { key: "linkAt", label: "Link selector", hint: "Inside an item. Empty uses the first link.", required: false },
  { key: "dateAt", label: "Date selector", hint: "Inside an item. Empty uses the first time element.", required: false },
  { key: "summaryAt", label: "Summary selector", hint: "Inside an item. Empty uses the first paragraph.", required: false },
];

const JSON_FIELDS: FieldSpec[] = [
  { key: "itemsAt", label: "List path", hint: "Dot path to the list, such as data.items. Empty if the answer is the list.", required: false },
  { key: "titleAt", label: "Title path", hint: "Inside an item, such as title or attributes.name.", required: true },
  { key: "linkAt", label: "Link path", hint: "Inside an item. Empty for no link.", required: false },
  { key: "dateAt", label: "Date path", hint: "Inside an item. Empty uses the time it was first seen.", required: false },
  { key: "summaryAt", label: "Summary path", hint: "Inside an item. Empty for no summary.", required: false },
];

/** The field-map inputs the form shows for a kind: none for rss and api. */
export const fieldsFor = (kind: NewsSourceKind): FieldSpec[] => (kind === "scrape" ? SCRAPE_FIELDS : kind === "json" ? JSON_FIELDS : []);

/** The address label, which depends on the API for the `api` kind. */
export function urlLabel(kind: NewsSourceKind, api: NewsApi | ""): string {
  if (kind === "api") return api === "github-releases" ? "Repository address" : "Status page address";
  if (kind === "rss") return "Feed address";
  return kind === "json" ? "JSON address" : "Page address";
}

export type DraftErrors = Partial<Record<DraftField, string>>;

/** Field errors for the form; an empty object when it can be saved. `kind` is fixed on an edit, so it is not checked there. */
export function draftErrors(d: NewsSourceDraft, _isNew = true): DraftErrors {
  const out: DraftErrors = {};
  if (line(d.name, NEWS_LIMITS.name) === "") out.name = NEWS_MESSAGES.name;
  if (healNewsUrl(d.url.trim()) === null) out.url = NEWS_MESSAGES.url;
  if (d.kind === "api" && d.api === "") out.api = NEWS_MESSAGES.api;
  if (d.kind === "scrape" && line(d.itemsAt, NEWS_LIMITS.at) === "") out.itemsAt = NEWS_MESSAGES.itemsAt;
  if (d.kind === "json" && line(d.titleAt, NEWS_LIMITS.at) === "") out.titleAt = NEWS_MESSAGES.titleAt;
  return out;
}

/**
 * New (original null): every field plus `kind`. Edit: only the fields that differ after normalising, and no `kind`;
 * the result may be empty (nothing changed). Never `preset`. Call only while draftErrors is empty.
 */
export function draftPatch(d: NewsSourceDraft, original: NewsSourceView | null): NewsSourcePatch {
  const mapped = d.kind === "json" || d.kind === "scrape";
  const at = (v: string): string => (mapped ? line(v, NEWS_LIMITS.at) : "");
  const next = {
    name: line(d.name, NEWS_LIMITS.name),
    url: healNewsUrl(d.url.trim()) ?? d.url.trim(),
    enabled: d.enabled,
    itemKind: d.itemKind,
    api: d.kind === "api" ? d.api : ("" as const),
    itemsAt: at(d.itemsAt), titleAt: at(d.titleAt), linkAt: at(d.linkAt), dateAt: at(d.dateAt), summaryAt: at(d.summaryAt),
  };
  if (original === null) return { kind: d.kind, ...next };
  const patch: NewsSourcePatch = {};
  for (const k of Object.keys(next) as (keyof typeof next)[]) {
    if (next[k] !== original[k]) (patch as Record<string, unknown>)[k] = next[k];
  }
  return patch;
}
