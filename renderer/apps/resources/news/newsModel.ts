// What the News section, the dashboard teaser, the strip and the nav badge show, computed from the item list. Pure:
// no React, no DOM, no clock (every time-based function takes `now`).
import type { NewsItemView } from "../../../../shared/news/items";
import {
  NEWS_ITEM_KINDS, NEWS_ITEM_KIND_LABELS, type NewsItemKind, type NewsPreset, type NewsSourceView,
} from "../../../../shared/news/sources";
import type { IconName } from "../../../components/common/Icon";
import type { StatusTone } from "../../../components/common/StatusDot";
import { plural } from "../../../utils/plural";
import { byName } from "../../../utils/byName";
import type { AttentionItem } from "../../dashboard/intelModel";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const STRIP_CAP = 12;
export const STRIP_DAYS = 7;
export const PREVIEW_CAP = 5;

// ---- tone and order

type ToneInput = Pick<NewsItemView, "kind" | "state">;

/** An open incident is trouble; open maintenance is notable; the rest is quiet. */
export const isOpenIncident = (item: ToneInput): boolean => item.kind === "incident" && item.state === "open";

export function kindTone(item: ToneInput): StatusTone {
  if (isOpenIncident(item)) return "danger";
  return item.kind === "maintenance" && item.state === "open" ? "accent" : "muted";
}

/** Open incidents first (newest first), then everything else, newest first. Stable; the input is not changed. */
export function orderNews(items: readonly NewsItemView[]): NewsItemView[] {
  const rank = (i: NewsItemView): number => (isOpenIncident(i) ? 0 : 1);
  return [...items].sort((a, b) => rank(a) - rank(b) || b.publishedAt - a.publishedAt);
}

export const openIncidentCount = (items: readonly NewsItemView[]): number => items.filter(isOpenIncident).length;

// ---- icons

const KIND_ICONS: Record<NewsItemKind, IconName> = { incident: "siren", maintenance: "tools", release: "package", announcement: "megaphone" };

/** The mark before an item's kind label. */
export const kindIcon = (kind: NewsItemKind): IconName => KIND_ICONS[kind];

const PRESET_ICONS: Readonly<Record<string, IconName>> = {
  "github-status": "github", "cloudflare-status": "cloud", "netlify-status": "netlify", "netlify-changelog": "netlify",
  "vercel-status": "vercel", "npm-status": "npm", "pnpm-releases": "pnpm",
};

/** A brand mark for a catalogue preset id, or null when it has none. */
export const presetIcon = (preset: string): IconName | null => PRESET_ICONS[preset] ?? null;

/** The mark for a source: its preset's logo, or the feed mark for the owner's own sources (and presets with no logo). */
export const sourceIcon = (preset: string): IconName => presetIcon(preset) ?? "rss";

// ---- filters

export interface NewsFilters { kind: NewsItemKind | "all"; sourceId: string | "all" }
export const EMPTY_NEWS_FILTERS: NewsFilters = { kind: "all", sourceId: "all" };

export const newsFiltersActive = (f: NewsFilters): boolean => f.kind !== "all" || f.sourceId !== "all";

export const filterNews = (items: readonly NewsItemView[], f: NewsFilters): NewsItemView[] =>
  items.filter((i) => (f.kind === "all" || i.kind === f.kind) && (f.sourceId === "all" || i.sourceId === f.sourceId));

export interface Option<T extends string> { value: T; label: string }

/** All sources first, then the sources by name. */
export function sourceOptions(sources: readonly NewsSourceView[]): Option<string>[] {
  return [{ value: "all", label: "All sources" }, ...[...sources].sort(byName).map((s) => ({ value: s.id, label: s.name }))];
}

export const kindOptions = (): Option<NewsItemKind | "all">[] =>
  [{ value: "all", label: "All kinds" }, ...NEWS_ITEM_KINDS.map((k) => ({ value: k, label: NEWS_ITEM_KIND_LABELS[k] }))];

// ---- new items

/** Published after the owner last looked; with no last look everything is new. */
export const isNew = (item: Pick<NewsItemView, "publishedAt">, seenAt: number | null): boolean =>
  seenAt === null || item.publishedAt > seenAt;

export const newCount = (items: readonly NewsItemView[], seenAt: number | null): number =>
  items.filter((i) => isNew(i, seenAt)).length;

// ---- time

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then "12 Nov" (local time; locale-independent). */
export function relativeTime(t: number, now: number): string {
  const diff = now - t;
  if (diff < MIN) return "just now";   // also a time a little in the future (clock skew)
  if (diff < HOUR) return `${Math.floor(diff / MIN)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  const days = Math.floor(diff / DAY);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

// ---- the dashboard preview

export function previewItems(items: readonly NewsItemView[], cap: number = PREVIEW_CAP): NewsItemView[] {
  return orderNews(items).slice(0, Math.max(0, cap));
}
export const moreCount = (items: readonly NewsItemView[], cap: number = PREVIEW_CAP): number => Math.max(0, items.length - cap);

// ---- the strip (the shape of NewsStripItem in components/common/NewsStrip.tsx, declared here structurally)

export interface StripItem { id: string; label: string; text: string; meta: string; tone: StatusTone }
export interface StripLead { text: string; tone?: StatusTone; alert?: boolean; icon?: IconName }

const startsWith = (title: string, name: string): boolean => title.toLowerCase().startsWith(name.toLowerCase());

/** Every open incident, then items from the last 7 days (newest first), at most 12. */
export function stripItems(items: readonly NewsItemView[], now: number): StripItem[] {
  const recent = (i: NewsItemView): boolean => now - i.publishedAt <= STRIP_DAYS * DAY;
  return orderNews(items.filter((i) => isOpenIncident(i) || recent(i))).slice(0, STRIP_CAP).map((i) => ({
    id: i.id,
    label: NEWS_ITEM_KIND_LABELS[i.kind],
    text: startsWith(i.title, i.sourceName) ? i.title : `${i.sourceName}: ${i.title}`,
    meta: relativeTime(i.publishedAt, now),
    tone: kindTone(i),
  }));
}

export function stripLead(items: readonly NewsItemView[]): StripLead {
  const n = openIncidentCount(items);
  if (n === 0) return { text: "News", icon: "rss" };
  return { text: n === 1 ? "Incident" : plural(n, "incident", "incidents"), tone: "danger", alert: true, icon: kindIcon("incident") };
}

// ---- the catalogue

export interface PresetRow { preset: NewsPreset; on: boolean; sourceId: string | null; enabled: boolean; lastError: string | null }
export interface PresetGroup { group: NewsPreset["group"]; rows: PresetRow[] }

/** Catalogue rows grouped by `group` (groups and rows in catalogue order), with the state of the source made from each. */
export function presetRows(presets: readonly NewsPreset[], sources: readonly NewsSourceView[]): PresetGroup[] {
  const groups: PresetGroup[] = [];
  for (const preset of presets) {
    const s = sources.find((x) => x.preset === preset.id) ?? null;
    const row: PresetRow = { preset, on: s !== null, sourceId: s?.id ?? null, enabled: s?.enabled ?? false, lastError: s?.lastError ?? null };
    const g = groups.find((x) => x.group === preset.group);
    if (g) g.rows.push(row);
    else groups.push({ group: preset.group, rows: [row] });
  }
  return groups;
}

/** The owner's own sources (no preset), by name. */
export const ownSources = (sources: readonly NewsSourceView[]): NewsSourceView[] =>
  sources.filter((s) => s.preset === "").sort(byName);

// ---- dashboard attention

/** One danger row per source with an open incident: the newest one's title, "(+N more)" for the rest. */
export function newsAttention(items: readonly NewsItemView[]): AttentionItem[] {
  const bySource = new Map<string, NewsItemView[]>();
  for (const i of orderNews(items.filter(isOpenIncident))) bySource.set(i.sourceId, [...(bySource.get(i.sourceId) ?? []), i]);
  return [...bySource.values()].map((list) => ({
    kind: "news" as const, projectId: null, name: list[0].sourceName, tone: "danger" as const,
    detail: list.length > 1 ? `${list[0].title} (+${list.length - 1} more)` : list[0].title,
  }));
}
