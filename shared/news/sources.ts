// A news source on the Resources screen: one feed, API or page that main fetches for status and release news.
// Main-only collection; the page edits one through a healed NewsSourcePatch. The address is the owner's own (or a
// preset's), so main checks it again before every request (electron/features/news/newsGuard.ts).
import type { CollectionSpec, RecordBase } from "../collections/base";
import { bool, isObject, line, oneOf, timestamp } from "../collections/heal";
import { healLink } from "../projects/record";

export const NEWS_LIMITS = {
  max: 40, name: 60, at: 200, error: 200, preset: 40,
  title: 200, summary: 400, guid: 300,
  perSource: 100,   // items kept per source
  days: 90,         // items older than this are dropped
  view: 300,        // items sent to the page, newest first
  test: 5,          // items a test run shows
} as const;

/** How a source is read. Fixed after create. */
export const NEWS_SOURCE_KINDS = ["rss", "json", "api", "scrape"] as const;
export type NewsSourceKind = (typeof NEWS_SOURCE_KINDS)[number];
export const NEWS_SOURCE_KIND_LABELS: Record<NewsSourceKind, string> = {
  rss: "RSS or Atom feed", json: "JSON", api: "Service API", scrape: "Web page",
};

/** What an item is about. An open incident is the one that raises attention. */
export const NEWS_ITEM_KINDS = ["incident", "maintenance", "release", "announcement"] as const;
export type NewsItemKind = (typeof NEWS_ITEM_KINDS)[number];
export const NEWS_ITEM_KIND_LABELS: Record<NewsItemKind, string> = {
  incident: "Incident", maintenance: "Maintenance", release: "Release", announcement: "Announcement",
};

/** A source's kind for its items: one fixed kind, or `auto` (the adapter's own answer, else keywords in the title). */
export const NEWS_SOURCE_ITEM_KINDS = ["auto", ...NEWS_ITEM_KINDS] as const;
export type NewsSourceItemKind = (typeof NEWS_SOURCE_ITEM_KINDS)[number];

/** The APIs the `api` kind knows. `statuspage`: url is the status page; `github-releases`: url is the repository page. */
export const NEWS_APIS = ["statuspage", "github-releases"] as const;
export type NewsApi = (typeof NEWS_APIS)[number];
export const NEWS_API_LABELS: Record<NewsApi, string> = { statuspage: "Statuspage", "github-releases": "GitHub releases" };

export interface NewsSourceFields {
  name: string;                  // never empty
  kind: NewsSourceKind;          // fixed after create
  url: string;                   // https, no credentials, default port
  preset: string;                // id in NEWS_PRESETS, or "" for the owner's own source
  enabled: boolean;              // a disabled source is not fetched; its items stay until they age out
  itemKind: NewsSourceItemKind;
  api: NewsApi | "";             // `api` kind only; "" otherwise
  // The field map. `json`: dot paths ("data.items", "title"; "" for itemsAt = the answer itself is the list).
  // `scrape`: CSS selectors (itemsAt = each item; the rest are looked up inside an item; "" = a sensible default).
  // Unused ("") for `rss` and `api`.
  itemsAt: string;
  titleAt: string;
  linkAt: string;
  dateAt: string;
  summaryAt: string;
  lastError: string | null;      // owner-readable, main-written after a failed fetch; null after a good one
  lastFetchedAt: number | null;
}

export type NewsSourceRecord = RecordBase & NewsSourceFields;
export interface NewsSourceView extends NewsSourceFields { id: string; createdAt: number; updatedAt: number }

/** What the page may send. `kind` and `preset` are honoured only by create. */
export type NewsSourcePatch = Partial<Omit<NewsSourceFields, "lastError" | "lastFetchedAt">>;

/** A catalogue entry: everything a source needs but the owner's own state. */
export interface NewsPreset extends Pick<NewsSourceFields, "name" | "kind" | "url" | "itemKind" | "api" | "itemsAt" | "titleAt" | "linkAt" | "dateAt" | "summaryAt"> {
  id: string;                    // [a-z0-9-], stable: stored in a source's `preset`
  group: "Status" | "Releases";
  about: string;                 // one line for the catalogue
}

export const NEWS_MESSAGES = {
  name: "Enter a name.",
  url: "Enter an https address, such as https://example.com/feed.xml.",
  api: "Choose which API this source uses.",
  itemsAt: "Enter a selector that matches each news item on the page.",
  titleAt: "Enter where the title is.",
  full: `You can keep at most ${NEWS_LIMITS.max} news sources.`,
  preset: "That preset is not in the catalogue.",
  duplicate: "That preset is already on.",
} as const;

/** healLink plus the default port only. Main's guard adds the host rules. */
export function healNewsUrl(x: unknown): string | null {
  const href = healLink(x);
  if (href === null) return null;
  return new URL(href).port === "" ? href : null;
}

const AT_KEYS = ["itemsAt", "titleAt", "linkAt", "dateAt", "summaryAt"] as const;
const usesMap = (kind: NewsSourceKind): boolean => kind === "json" || kind === "scrape";
const isApi = (x: unknown): x is NewsApi => (NEWS_APIS as readonly unknown[]).includes(x);

/** A stored record's fields; null when the name is empty or the address is unusable. */
export function healNewsSource(raw: unknown): NewsSourceFields | null {
  if (!isObject(raw)) return null;
  const name = line(raw.name, NEWS_LIMITS.name);
  const url = healNewsUrl(raw.url);
  if (name === "" || url === null) return null;
  const kind = oneOf(raw.kind, NEWS_SOURCE_KINDS, "rss");
  const at = (k: (typeof AT_KEYS)[number]): string => (usesMap(kind) ? line(raw[k], NEWS_LIMITS.at) : "");
  const err = line(raw.lastError, NEWS_LIMITS.error);
  return {
    name, kind, url,
    preset: line(raw.preset, NEWS_LIMITS.preset),
    enabled: bool(raw.enabled, true),
    itemKind: oneOf(raw.itemKind, NEWS_SOURCE_ITEM_KINDS, "auto"),
    api: kind === "api" ? (isApi(raw.api) ? raw.api : "statuspage") : "",
    itemsAt: at("itemsAt"), titleAt: at("titleAt"), linkAt: at("linkAt"), dateAt: at("dateAt"), summaryAt: at("summaryAt"),
    lastError: err === "" ? null : err,
    lastFetchedAt: timestamp(raw.lastFetchedAt),
  };
}

/** Keeps only page-editable keys with valid values; an invalid value drops that key. */
export function healNewsSourcePatch(raw: unknown): NewsSourcePatch {
  const out: NewsSourcePatch = {};
  if (!isObject(raw)) return out;
  const name = line(raw.name, NEWS_LIMITS.name);
  if (name !== "") out.name = name;
  if ((NEWS_SOURCE_KINDS as readonly unknown[]).includes(raw.kind)) out.kind = raw.kind as NewsSourceKind;
  const url = healNewsUrl(raw.url);
  if (url !== null) out.url = url;
  if (typeof raw.preset === "string") out.preset = line(raw.preset, NEWS_LIMITS.preset);
  if (typeof raw.enabled === "boolean") out.enabled = raw.enabled;
  if ((NEWS_SOURCE_ITEM_KINDS as readonly unknown[]).includes(raw.itemKind)) out.itemKind = raw.itemKind as NewsSourceItemKind;
  if (raw.api === "" || isApi(raw.api)) out.api = raw.api;
  for (const k of AT_KEYS) if (typeof raw[k] === "string") out[k] = line(raw[k], NEWS_LIMITS.at);
  return out;
}

/**
 * Why a source cannot be saved, in the owner's words, or null. `kind` is the kind in force (the stored one for an
 * edit). A key that was sent but did not survive healing is an error; with `requireAll` (a new source) a missing
 * name or address is one too, and so is what the kind cannot work without.
 */
export function newsSourcePatchProblem(raw: unknown, kind: NewsSourceKind, requireAll: boolean): string | null {
  const sent = isObject(raw) ? raw : {};
  const patch = healNewsSourcePatch(raw);
  const has = (k: string): boolean => Object.hasOwn(sent, k);
  if (patch.name === undefined && (requireAll || has("name"))) return NEWS_MESSAGES.name;
  if (patch.url === undefined && (requireAll || has("url"))) return NEWS_MESSAGES.url;
  if (kind === "api" && ((requireAll && !patch.api) || (has("api") && !patch.api))) return NEWS_MESSAGES.api;
  if (kind === "scrape" && ((requireAll && !patch.itemsAt) || (has("itemsAt") && !patch.itemsAt))) return NEWS_MESSAGES.itemsAt;
  if (kind === "json" && ((requireAll && !patch.titleAt) || (has("titleAt") && !patch.titleAt))) return NEWS_MESSAGES.titleAt;
  return null;
}

/** Only main opens it (openCollection(newsSourceSpec)). */
export const newsSourceSpec: CollectionSpec<NewsSourceFields> = {
  name: "news-sources", version: 1, max: NEWS_LIMITS.max, heal: healNewsSource,
};

export function toNewsSourceView(r: NewsSourceRecord): NewsSourceView {
  return {
    id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt,
    name: r.name, kind: r.kind, url: r.url, preset: r.preset, enabled: r.enabled, itemKind: r.itemKind, api: r.api,
    itemsAt: r.itemsAt, titleAt: r.titleAt, linkAt: r.linkAt, dateAt: r.dateAt, summaryAt: r.summaryAt,
    lastError: r.lastError, lastFetchedAt: r.lastFetchedAt,
  };
}

/** The fields of a new source made from a catalogue entry. */
export function presetFields(p: NewsPreset): NewsSourceFields {
  return {
    name: p.name, kind: p.kind, url: p.url, preset: p.id, enabled: true, itemKind: p.itemKind, api: p.api,
    itemsAt: p.itemsAt, titleAt: p.titleAt, linkAt: p.linkAt, dateAt: p.dateAt, summaryAt: p.summaryAt,
    lastError: null, lastFetchedAt: null,
  };
}
