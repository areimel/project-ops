import type { IconName } from "../../components/common/Icon";
// What the dashboard's situation board shows, computed from the project list. Pure: no React, no DOM, no clock
// (every function takes `now`).
import { localDayKey } from "../../../shared/projects/record";
import type { ProjectView } from "../../../shared/projects/view";
import type { StatusTone } from "../../components/common/StatusDot";
import { stackLabel } from "../projects/cardModel";
import { defaultFilters, DAY, fold, UNCATEGORISED, type ProjectFilters } from "../projects/projectsModel";
import type { ServiceView } from "../../../shared/usage/services";
import { meterAmounts, meterLevel, meterPercent, renewalCountdown } from "../resources/resourcesModel";
import { plural } from "../../utils/plural";
import { byName } from "../../utils/byName";
import { brand } from "../../../shared/brand";
import { showsUpdateNotice, type UpdateState } from "../../../shared/update";

export interface StatusCounts { total: number; active: number; paused: number; archived: number; dirty: number; missing: number }

export function statusCounts(projects: readonly ProjectView[]): StatusCounts {
  const c: StatusCounts = { total: projects.length, active: 0, paused: 0, archived: 0, dirty: 0, missing: 0 };
  for (const p of projects) {
    c[p.status] += 1;
    if (p.missing) c.missing += 1;
    else if (p.dirty === true && p.status !== "archived") c.dirty += 1;   // as attentionItems counts it
  }
  return c;
}

/** The time of the most recent scan of any project, or null when none was scanned. */
export function lastScanAt(projects: readonly ProjectView[]): number | null {
  let best: number | null = null;
  for (const p of projects) if (p.scannedAt !== null && (best === null || p.scannedAt > best)) best = p.scannedAt;
  return best;
}

// ---- attention

export const STALE_DAYS = 30;

export type AttentionKind = "missing" | "dirty" | "stale" | "unsorted" | "tasks" | "usage" | "news" | "update";

/** The kinds that name a project (the status line counts these only). */
const PROJECT_KINDS: readonly AttentionKind[] = ["missing", "dirty", "stale"];
/** The mark before an attention row, by what it is about. */
export const ATTENTION_ICONS: Record<AttentionKind, IconName> = {
  missing: "folder-x", dirty: "git-commit", stale: "hourglass", unsorted: "label", tasks: "calendar-alert", usage: "speed-fast", news: "siren", update: "package",
};
export const attentionIcon = (item: Pick<AttentionItem, "kind">): IconName => ATTENTION_ICONS[item.kind];

export interface AttentionItem { kind: AttentionKind; projectId: string | null; name: string; detail: string; tone: StatusTone }

/** The stored-filter update that shows the uncategorised projects (the other filters are cleared). */
export const UNSORTED_FILTER = (_f: ProjectFilters): ProjectFilters => ({ ...defaultFilters(), category: UNCATEGORISED });

export function attentionItems(projects: readonly ProjectView[], now: number): AttentionItem[] {
  const item = (p: ProjectView, kind: AttentionKind, detail: string, tone: StatusTone): AttentionItem =>
    ({ kind, projectId: p.id, name: p.name, detail, tone });
  const live = projects.filter((p) => p.status !== "archived");
  const missing = projects.filter((p) => p.missing).sort(byName).map((p) => item(p, "missing", "Folder missing", "danger"));
  const dirty = live.filter((p) => !p.missing && p.dirty === true).sort(byName)
    .map((p) => item(p, "dirty", p.branch ? `Uncommitted changes on ${p.branch}` : "Uncommitted changes", "accent"));
  const stale = live
    .filter((p) => p.status === "active" && !p.missing && p.lastCommitAt !== null && Math.floor((now - p.lastCommitAt) / DAY) > STALE_DAYS)
    .sort((a, b) => (a.lastCommitAt as number) - (b.lastCommitAt as number) || byName(a, b))
    .map((p) => item(p, "stale", `No commit in ${plural(Math.floor((now - (p.lastCommitAt as number)) / DAY), "day", "days")}`, "muted"));
  // Exactly what UNSORTED_FILTER shows on the grid: no category (tags do not matter there).
  const unsorted = live.filter((p) => p.category.trim() === "").length;
  const summary: AttentionItem[] = unsorted > 0
    ? [{
      kind: "unsorted", projectId: null, name: "Unsorted", tone: "muted",
      detail: `${unsorted} ${unsorted === 1 ? "project has" : "projects have"} no category`,
    }]
    : [];
  return [...missing, ...dirty, ...stale, ...summary];
}

/** One summary row when any task is overdue (opens the Tasks screen), else none. */
export function taskAttention(intel: { overdue: number }): AttentionItem[] {
  if (intel.overdue <= 0) return [];
  return [{ kind: "tasks", projectId: null, name: "Tasks", detail: `${plural(intel.overdue, "task", "tasks")} overdue`, tone: "danger" }];
}

/** The task rows go after the leading danger rows (missing folders), so the list stays most severe first. */
export function withTaskAttention(items: readonly AttentionItem[], taskRows: readonly AttentionItem[]): AttentionItem[] {
  const at = items.findIndex((i) => i.tone !== "danger");
  const cut = at < 0 ? items.length : at;
  return [...items.slice(0, cut), ...taskRows, ...items.slice(cut)];
}

/** News rows (open incidents, danger) go in the same place: after the task rows, before the first lesser row. */
export const withNewsAttention = withTaskAttention;

/**
 * The app's own update as one row (kind "update", accent, no project) while the page points at a release: the
 * shell's footer cell shows on the same rule (`showsUpdateNotice`). It opens the update dialog.
 */
export function updateAttention(state: UpdateState, skipped: string): AttentionItem[] {
  if (!state.release || !showsUpdateNotice(state, skipped)) return [];
  const detail = state.phase === "ready" ? "Ready to install"
    : state.phase === "downloading" ? "Downloading the update"
      : state.phase === "installing" ? "Installing the update" : "Update available";
  return [{ kind: "update", projectId: null, name: `${brand.name} ${state.release.version}`, detail, tone: "accent" }];
}

/** A renewal this close (in days, today included) gets a row. */
export const RENEWAL_ROW_DAYS = 7;

const TONE_RANK: Record<StatusTone, number> = { danger: 0, accent: 1, muted: 2, success: 3 };

/**
 * The Resources screen's services as attention rows (kind "usage", no project). One row per service: a meter past its
 * limit (danger, else a meter at 80 % or more, accent); a renewal within RENEWAL_ROW_DAYS (accent); a failed last
 * fetch (muted). A meter without a limit makes no row. Most severe first.
 */
export function usageAttention(services: readonly ServiceView[], now: number): AttentionItem[] {
  const out: AttentionItem[] = [];
  const row = (s: ServiceView, detail: string, tone: StatusTone) => out.push({ kind: "usage", projectId: null, name: s.name, detail, tone });
  for (const s of services) {
    const over = s.meters.filter((m) => meterLevel(m) === "over").sort((a, b) => (meterPercent(b) ?? 0) - (meterPercent(a) ?? 0))[0];
    const near = s.meters.find((m) => meterLevel(m) === "warn");
    const meter = over ?? near;
    if (meter) row(s, `${meter.label} ${meterAmounts(meter)}`, over ? "danger" : "accent");
    const days = renewalCountdown(s.renewal, now);
    if (days !== null && days >= 0 && days <= RENEWAL_ROW_DAYS) row(s, days === 0 ? "Renews today" : `Renews in ${plural(days, "day", "days")}`, "accent");
    if (s.lastError) row(s, s.lastError, "muted");
  }
  return out.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
}

// ---- commits and events

/**
 * The plate's one-line summary: what needs attention by kind, then the next launch. `clear` is true when no project
 * needs attention (an unsorted row alone does not count as trouble).
 */
export function statusLine(items: readonly AttentionItem[], upcoming: readonly Launch[]): { clear: boolean; text: string } {
  const count = (k: AttentionKind) => items.filter((i) => i.kind === k).length;
  const parts = [
    [count("missing"), "missing"], [count("dirty"), "uncommitted"], [count("stale"), "stale"],
  ].filter(([n]) => (n as number) > 0).map(([n, label]) => `${n} ${label}`);
  const flagged = items.filter((i) => PROJECT_KINDS.includes(i.kind)).length;
  let text = flagged === 0 ? "All clear: no project needs attention" : `${plural(flagged, "project needs", "projects need")} attention: ${parts.join(", ")}`;
  const next = upcoming[0];
  if (next) text += next.days === 0 ? `. ${next.name} launches today` : `. Next launch: ${next.name} in ${plural(next.days, "day", "days")}`;
  return { clear: flagged === 0, text };
}

export interface CalendarDay { date: string; count: number; level: number }
export interface CommitCalendar { days: CalendarDay[]; total: number; activeDays: number; busiest: number }

export const CALENDAR_LEVELS = 4;

/**
 * Commits per local day over `days` days ending today, oldest first, every day present (the calendar wants a full
 * range), summed over every project (a missing folder's history still happened). The level is 0 for no commits,
 * else 1 to CALENDAR_LEVELS relative to the busiest day.
 */
export function commitCalendar(projects: readonly ProjectView[], now: number, days = 365): CommitCalendar {
  const keys: string[] = [];
  const d = new Date(now);
  for (let i = days - 1; i >= 0; i--) keys.push(localDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i).getTime()));
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const p of projects) {
    for (const [day, n] of p.commitDays) {
      const c = counts.get(day);
      if (c !== undefined) counts.set(day, c + n);
    }
  }
  const busiest = Math.max(0, ...counts.values());
  let total = 0;
  let activeDays = 0;
  const out = keys.map((date) => {
    const count = counts.get(date) ?? 0;
    total += count;
    if (count > 0) activeDays += 1;
    return { date, count, level: count === 0 ? 0 : Math.ceil((CALENDAR_LEVELS * count) / busiest) };
  });
  return { days: out, total, activeDays, busiest };
}

/** The tooltip and screen-reader text for one calendar day. */
export const calendarDayText = (d: Pick<CalendarDay, "date" | "count">): string =>
  `${d.count === 0 ? "No commits" : plural(d.count, "commit", "commits")} on ${d.date}`;

export interface LatestEvent { projectId: string; name: string; kind: "commit" | "opened" | "edited"; at: number }

export function latestEvents(projects: readonly ProjectView[], now: number, limit = 5): LatestEvent[] {
  const events: LatestEvent[] = [];
  for (const p of projects) {
    const add = (kind: LatestEvent["kind"], at: number | null) => {
      if (at !== null && at <= now) events.push({ projectId: p.id, name: p.name, kind, at });
    };
    add("commit", p.lastCommitAt);
    add("opened", p.lastOpenedAt);
    add("edited", p.updatedAt);
  }
  return events.sort((a, b) => b.at - a.at || byName(a, b)).slice(0, limit);
}

// ---- launches

export interface Launch { projectId: string; name: string; date: string; days: number }

const RECENT_DAYS = 90;

export function launchSchedule(projects: readonly ProjectView[], now: number): { upcoming: Launch[]; recent: Launch[] } {
  // Today's local calendar date, as UTC midnight like the parsed launch dates, so "T-0" flips at local midnight.
  const d = new Date(now);
  const today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const all: Launch[] = [];
  for (const p of projects) {
    const date = p.site.launchDate;
    if (p.missing || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const at = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(at)) continue;
    all.push({ projectId: p.id, name: p.name, date, days: Math.round((at - today) / DAY) });
  }
  const upcoming = all.filter((l) => l.days >= 0).sort((a, b) => a.days - b.days || byName(a, b));
  const recent = all.filter((l) => l.days < 0 && l.days >= -RECENT_DAYS).sort((a, b) => b.days - a.days || byName(a, b));
  return { upcoming, recent };
}

// ---- breakdown

export interface BreakdownRow { id: string; label: string; count: number }
export type BreakdownKey = "stack" | "category";

/** Rows by stack or category (archived left out), biggest first; what falls past `top` is one "Other" row (id ""). */
export function breakdown(projects: readonly ProjectView[], key: BreakdownKey, top = 6): BreakdownRow[] {
  const rows = new Map<string, BreakdownRow>();
  const bump = (id: string, label: string, mapKey = id) => {
    const row = rows.get(mapKey) ?? { id, label, count: 0 };
    row.count += 1;
    rows.set(mapKey, row);
  };
  for (const p of projects) {
    if (p.status === "archived") continue;
    if (key === "stack") {
      for (const id of new Set(p.stack)) bump(id, stackLabel(id));
    } else {
      const c = p.category.trim();
      if (c === "") bump(UNCATEGORISED, "Uncategorised");
      else bump(c, c, fold(c));   // names that differ only by case are one row, in the first spelling seen
    }
  }
  const sorted = [...rows.values()].sort((a, b) => b.count - a.count || byName({ name: a.label }, { name: b.label }));
  if (sorted.length <= top) return sorted;
  const rest = sorted.slice(top).reduce((n, r) => n + r.count, 0);
  return [...sorted.slice(0, top), { id: "", label: "Other", count: rest }];
}

/**
 * The stored-filter update for clicking a breakdown row, or null for the "Other" row. A stack row's id is the stack
 * id, a category row's the category text, and the uncategorised row's is UNCATEGORISED.
 */
export function breakdownFilter(key: BreakdownKey, id: string): ((f: ProjectFilters) => ProjectFilters) | null {
  if (id === "") return null;
  if (key === "stack") return () => ({ ...defaultFilters(), stack: [id] });
  return () => ({ ...defaultFilters(), category: id });
}
