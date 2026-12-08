// The Tasks screen's pure logic: filters, board columns, due dates, counts and dropdown options.
// The models take `todayKey` (localDayKey(Date.now())) as an argument and never read the clock.
import type { StatusTone } from "../../components/common/StatusDot";
import type { Option } from "../../components/common/Dropdown";
import { fold } from "../../utils/fold";
import type { ProjectView } from "../../../shared/projects/view";
import { columnIds } from "../../../shared/tasks/order";
import { TASK_STATUSES, type TaskPriority, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";

/** The Tasks screen's app id, for screens that navigate to it. */
export const TASKS_APP_ID = "tasks";
export const NO_PROJECT = "none";                // filter value for "tasks with no project"; never a record id
export const DONE_CAP = 20;
export const REMOVED_PROJECT = "Project removed";

export interface TaskFilters {
  query: string;
  project: string | null;                         // null = all; NO_PROJECT; or a project id
  priorities: TaskPriority[];                     // empty = all
}
export const DEFAULT_FILTERS: TaskFilters = { query: "", project: null, priorities: [] };

export const filtersActive = (f: TaskFilters): boolean =>
  f.query.trim() !== "" || f.project !== null || f.priorities.length > 0;

export interface ProjectLabel { name: string; removed: boolean }


/** null for no project; "Project removed" (removed: true) when the id is not among the page's (non-hidden) projects. */
export function projectLabel(task: Pick<TaskView, "projectId">, projectsById: ReadonlyMap<string, ProjectView>): ProjectLabel | null {
  if (task.projectId === null) return null;
  const p = projectsById.get(task.projectId);
  return p ? { name: p.name, removed: false } : { name: REMOVED_PROJECT, removed: true };
}

/** Order kept. A removed project's name for search is "Project removed". */
export function filterTasks(tasks: readonly TaskView[], f: TaskFilters, projectsById: ReadonlyMap<string, ProjectView>): TaskView[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  return tasks.filter((t) => {
    if (f.project === NO_PROJECT ? t.projectId !== null : f.project !== null && t.projectId !== f.project) return false;
    if (f.priorities.length > 0 && !f.priorities.includes(t.priority)) return false;
    if (words.length === 0) return true;
    const hay = fold([t.title, t.notes, ...t.tags, projectLabel(t, projectsById)?.name ?? ""].join("\n"));
    return words.every((w) => hay.includes(w));
  });
}

/** Per-status arrays in the given (stored) order; every status present, possibly empty. */
export function boardColumns(tasks: readonly TaskView[]): Record<TaskStatus, TaskView[]> {
  const out: Record<TaskStatus, TaskView[]> = { backlog: [], todo: [], doing: [], done: [] };
  for (const t of tasks) out[t.status].push(t);
  return out;
}

/** Done cut to DONE_CAP unless showAllDone; hiddenDone is how many were cut. Other columns untouched. */
export function capDone(columns: Record<TaskStatus, TaskView[]>, showAllDone: boolean): { columns: Record<TaskStatus, TaskView[]>; hiddenDone: number } {
  if (showAllDone || columns.done.length <= DONE_CAP) return { columns, hiddenDone: 0 };
  return { columns: { ...columns, done: columns.done.slice(0, DONE_CAP) }, hiddenDone: columns.done.length - DONE_CAP };
}

export function taskCounts(tasks: readonly TaskView[]): Record<TaskStatus, number> {
  const out: Record<TaskStatus, number> = { backlog: 0, todo: 0, doing: 0, done: 0 };
  for (const t of tasks) out[t.status] += 1;
  return out;
}

/** Not done, has a due date, and the date is before today (string compare of YYYY-MM-DD). */
export function isOverdue(task: Pick<TaskView, "status" | "due">, todayKey: string): boolean {
  return task.status !== "done" && task.due !== null && task.due < todayKey;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayNumber = (key: string): number => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86_400_000;

/**
 * The card's due text and tone: "Overdue, 3 days" (danger), "Due today" (accent), "Due tomorrow", "Due 12 Dec 2026";
 * null without a date. A done task is never urgent: its text is the plain date and its tone null.
 */
export function dueLabel(task: Pick<TaskView, "status" | "due">, todayKey: string): { text: string; tone: StatusTone | null } | null {
  if (task.due === null) return null;
  const date = `Due ${+task.due.slice(8, 10)} ${MONTHS[+task.due.slice(5, 7) - 1]} ${task.due.slice(0, 4)}`;
  if (task.status === "done") return { text: date, tone: null };
  const days = dayNumber(task.due) - dayNumber(todayKey);
  if (days < 0) return { text: `Overdue, ${-days} ${days === -1 ? "day" : "days"}`, tone: "danger" };
  if (days === 0) return { text: "Due today", tone: "accent" };
  if (days === 1) return { text: "Due tomorrow", tone: null };
  return { text: date, tone: null };
}

/** high -> "accent", low -> "muted", normal -> null (no marker). */
export function priorityTone(p: TaskPriority): StatusTone | null {
  return p === "high" ? "accent" : p === "low" ? "muted" : null;
}

/** A project's tasks in board order: open ones (not done) first by status order, then done. */
export function projectTasks(tasks: readonly TaskView[], projectId: string): TaskView[] {
  const mine = tasks.filter((t) => t.projectId === projectId);
  return TASK_STATUSES.flatMap((s) => mine.filter((t) => t.status === s));
}

export interface TasksIntel { open: number; overdue: number; dueToday: number }

/** Over all tasks: open = not done; overdue as isOverdue; dueToday = not done and due === todayKey. */
export function tasksIntel(tasks: readonly TaskView[], todayKey: string): TasksIntel {
  const out: TasksIntel = { open: 0, overdue: 0, dueToday: 0 };
  for (const t of tasks) {
    if (t.status === "done") continue;
    out.open += 1;
    if (isOverdue(t, todayKey)) out.overdue += 1;
    if (t.due === todayKey) out.dueToday += 1;
  }
  return out;
}

/** Dropdown options: "All projects" (""), "No project" (NO_PROJECT), projects by name; plus "Project removed" for `keepId`
 *  when it is set and not in the list, so a stored filter or a task's link is never lost silently. */
export function projectOptions(projects: readonly ProjectView[], keepId: string | null): Option<string>[] {
  const sorted = projects.slice().sort((a, b) => a.name.localeCompare(b.name));
  const out: Option<string>[] = [
    { value: "", label: "All projects" },
    { value: NO_PROJECT, label: "No project" },
    ...sorted.map((p) => ({ value: p.id, label: p.name })),
  ];
  if (keepId && keepId !== NO_PROJECT && !projects.some((p) => p.id === keepId)) out.push({ value: keepId, label: REMOVED_PROJECT });
  return out;
}

/** Every tag in use, case-insensitively unique (first spelling kept), A to Z: the dialog's suggestions. */
export function allTaskTags(tasks: readonly TaskView[]): string[] {
  const seen = new Map<string, string>();
  for (const t of tasks) for (const tag of t.tags) if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Open (not done) tasks per project id; tasks with no project are not counted. */
export function openTaskCounts(tasks: readonly TaskView[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === "done" || t.projectId === null) continue;
    counts.set(t.projectId, (counts.get(t.projectId) ?? 0) + 1);
  }
  return counts;
}

export const FEED_CAP = 8;

const RANK_AFTER_DUE: Record<TaskStatus, number> = { doing: 4, todo: 5, backlog: 6, done: 7 };

/** Days from `todayKey` to `key` (calendar days; both are YYYY-MM-DD). */
const daysBetween = (todayKey: string, key: string): number => dayNumber(key) - dayNumber(todayKey);

function feedRank(t: TaskView, todayKey: string): number {
  if (t.due !== null) {
    if (isOverdue(t, todayKey)) return 0;
    const days = daysBetween(todayKey, t.due);
    if (days === 0) return 1;
    if (days <= 7) return 2;
  }
  return RANK_AFTER_DUE[t.status];
}

/** The dashboard's task feed: open tasks only, ranked overdue (oldest first), due today, due within 7 days (by date),
 *  then in progress, to do, backlog; ties keep board order. At most `cap` shown; `more` is how many open ones are left out. */
export function feedTasks(tasks: readonly TaskView[], todayKey: string, cap = FEED_CAP): { shown: TaskView[]; more: number } {
  const open = tasks.filter((t) => t.status !== "done");
  const ranked = open.map((t, i) => ({ t, i, r: feedRank(t, todayKey) }));
  ranked.sort((a, b) => a.r - b.r || (a.r <= 2 ? (a.t.due ?? "").localeCompare(b.t.due ?? "") : 0) || a.i - b.i);
  const shown = ranked.slice(0, cap).map((x) => x.t);
  return { shown, more: open.length - shown.length };
}

/** Where a task sits now, as the arguments that put it back: its status and the next task of that status (null = last). */
export function undoTarget(tasks: readonly TaskView[], id: string): { status: TaskStatus; beforeId: string | null } | null {
  const task = tasks.find((x) => x.id === id);
  if (!task) return null;
  const ids = columnIds(tasks, task.status);
  return { status: task.status, beforeId: ids[ids.indexOf(id) + 1] ?? null };
}
