// What the chat's lookup tools answer with: compact JSON built from the same views the page gets (never a record,
// a path or a token). Pure. Lists are cut to fit a small model's context and say `truncated` when they are.
import { localDay } from "../../../../../shared/ai/newsAgent";
import type { NewsAssessment } from "../../../../../shared/ai/newsAgent";
import type { NewsItemView } from "../../../../../shared/news/items";
import type { ProjectView } from "../../../../../shared/projects/view";
import type { TaskView } from "../../../../../shared/tasks/tasks";
import type { ServiceView } from "../../../../../shared/usage/services";

export const TOOL_BUDGET = 6000;   // characters of JSON per result

export interface ToolFlags { tasks: boolean; news: boolean; usage: boolean }

export function toolNames(flags: ToolFlags): string[] {
  return [
    "list_projects", "get_project", ...(flags.tasks ? ["list_tasks"] : []), ...(flags.news ? ["list_news"] : []),
    ...(flags.usage ? ["list_services"] : []), "app_overview",
  ];
}

const fold = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const matches = (query: string | undefined, ...fields: (string | null | undefined)[]): boolean => {
  const words = fold(query ?? "").split(/\s+/).filter(Boolean);
  const all = fold(fields.filter(Boolean).join(" "));
  return words.every((w) => all.includes(w));
};
const cut = (s: string | null, max: number): string | null => (s && s.length > max ? `${s.slice(0, max - 1)}…` : s);
const date = (ms: number | null): string | null => (ms === null ? null : localDay(ms));
const size = (x: unknown): number => JSON.stringify(x).length;

/** As many rows, in order, as fit `limit` and the character budget. */
export function fit<T>(rows: readonly T[], limit = rows.length, budget = TOOL_BUDGET - 200): { total: number; items: T[]; truncated?: true } {
  const items: T[] = [];
  let used = 0;
  for (const row of rows.slice(0, limit)) {
    used += size(row) + 1;
    if (used > budget) break;
    items.push(row);
  }
  return { total: rows.length, items, ...(items.length < rows.length ? { truncated: true as const } : {}) };
}

const count = (limit: number | undefined, fallback: number): number =>
  Math.min(100, Math.max(1, Math.floor(limit || fallback)));

const openTasks = (tasks: readonly TaskView[], projectId: string): TaskView[] =>
  tasks.filter((t) => t.projectId === projectId && t.status !== "done");

export interface ProjectQuery { query?: string; status?: string; category?: string; stack?: string; limit?: number }

/** Pinned first, then by last commit. `tasks` is null when the Tasks feature is off. */
export function listProjects(projects: readonly ProjectView[], tasks: readonly TaskView[] | null, q: ProjectQuery) {
  const rows = projects
    .filter((p) => (!q.status || p.status === q.status)
      && (!q.category || fold(p.category) === fold(q.category))
      && (!q.stack || p.stack.some((s) => fold(s) === fold(q.stack!)))
      && matches(q.query, p.name, p.serial, p.description, p.category, p.tags.join(" "), p.stack.join(" "), p.site.client))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.lastCommitAt ?? 0) - (a.lastCommitAt ?? 0))
    .map((p) => ({
      id: p.id, name: p.name, serial: p.serial, status: p.status,
      ...(p.category ? { category: p.category } : {}),
      ...(p.tags.length ? { tags: p.tags.slice(0, 8) } : {}),
      ...(p.stack.length ? { stack: p.stack.slice(0, 6) } : {}),
      branch: p.branch, dirty: p.dirty, lastCommit: date(p.lastCommitAt),
      ...(p.missing ? { missing: true } : {}), ...(p.pinned ? { pinned: true } : {}),
      ...(tasks ? { openTasks: openTasks(tasks, p.id).length } : {}),
    }));
  return fit(rows, count(q.limit, 30));
}

/** By id, then serial (with or without its letters), then exact name, then the only name that holds the words. */
export function findProjects(projects: readonly ProjectView[], want: string): ProjectView[] {
  const w = fold(want.trim());
  if (w === "") return [];
  const tests: ((p: ProjectView) => boolean)[] = [
    (p) => p.id === w,
    (p) => fold(p.serial) === w || (/^\d{1,4}$/.test(w) && p.serialNo === Number(w)),
    (p) => fold(p.name) === w,
    (p) => matches(w, p.name),
  ];
  for (const test of tests) {
    const found = projects.filter(test);
    if (found.length > 0) return found;
  }
  return [];
}

function commitsWithin(p: ProjectView, days: number, now: number): number {
  const since = localDay(now - (days - 1) * 86_400_000);
  return p.commitDays.reduce((sum, [day, n]) => (day >= since ? sum + n : sum), 0);
}

const taskRow = (t: TaskView, project?: string) => ({
  title: cut(t.title, 120), status: t.status, priority: t.priority, ...(t.due ? { due: t.due } : {}),
  ...(project ? { project } : {}), ...(t.tags.length ? { tags: t.tags.slice(0, 5) } : {}),
  ...(t.notes ? { notes: cut(t.notes.replace(/\s+/g, " "), 120) } : {}),
});

export function getProject(projects: readonly ProjectView[], tasks: readonly TaskView[] | null, want: string, now: number) {
  const found = findProjects(projects, want);
  if (found.length === 0) return { error: "No project matches that. Use list_projects to see what there is." };
  if (found.length > 1) {
    return { error: "Several projects match.", matches: found.slice(0, 10).map((p) => ({ id: p.id, name: p.name, serial: p.serial })) };
  }
  const p = found[0];
  const { client, hosting, launchDate, services, notes } = p.site;
  const base = {
    id: p.id, name: p.name, serial: p.serial, status: p.status, category: p.category, tags: p.tags,
    description: cut(p.description, 600), stack: p.stack, folder: cut(p.folder, 200),
    pinned: p.pinned, missing: p.missing, branch: p.branch, dirty: p.dirty, lastCommit: date(p.lastCommitAt),
    commits: { last7Days: commitsWithin(p, 7, now), last30Days: commitsWithin(p, 30, now), last90Days: commitsWithin(p, 90, now) },
    site: { client, hosting, launchDate, services: services.slice(0, 15), notes: cut(notes, 1500) },
    links: Object.fromEntries(Object.entries(p.links).filter(([, url]) => typeof url === "string" && url.startsWith("https://"))
      .map(([key, url]) => [key, cut(url as string, 300)])),
    lastOpened: date(p.lastOpenedAt),
  };
  if (!tasks) return base;
  return { ...base, openTasks: fit(openTasks(tasks, p.id).map((t) => taskRow(t)), 20, Math.max(500, TOOL_BUDGET - 100 - size(base))) };
}

export interface TaskQuery { status?: string; projectId?: string; dueBefore?: string; overdueOnly?: boolean; query?: string; limit?: number }

const isOverdue = (t: TaskView, today: string): boolean => t.status !== "done" && t.due !== null && t.due < today;

/** Open tasks unless a status is named. Soonest due first. */
export function listTasks(tasks: readonly TaskView[], projects: readonly ProjectView[], q: TaskQuery, today: string) {
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const rows = tasks
    .filter((t) => (q.status ? t.status === q.status : t.status !== "done" || q.overdueOnly)
      && (!q.projectId || t.projectId === q.projectId)
      && (!q.dueBefore || (t.due !== null && t.due < q.dueBefore))
      && (!q.overdueOnly || isOverdue(t, today))
      && matches(q.query, t.title, t.notes, t.tags.join(" "), names.get(t.projectId ?? "")))
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))
    .map((t) => ({ ...taskRow(t, names.get(t.projectId ?? "")), ...(isOverdue(t, today) ? { overdue: true } : {}) }));
  return fit(rows, count(q.limit, 30));
}

export interface NewsQuery { kind?: string; openOnly?: boolean; sinceDays?: number; query?: string; limit?: number }

/** Open incidents first, then the newest. */
export function listNews(items: readonly NewsItemView[], assessments: readonly NewsAssessment[], q: NewsQuery, now: number) {
  const byItem = new Map(assessments.map((a) => [a.itemId, a]));
  const since = q.sinceDays ? now - q.sinceDays * 86_400_000 : 0;
  const rows = items
    .filter((i) => (!q.kind || i.kind === q.kind) && (!q.openOnly || i.state === "open") && i.publishedAt >= since
      && matches(q.query, i.title, i.summary, i.sourceName))
    .sort((a, b) => Number(b.state === "open") - Number(a.state === "open") || b.publishedAt - a.publishedAt)
    .map((i) => {
      const a = byItem.get(i.id);
      return {
        title: cut(i.title, 160), source: i.sourceName, kind: i.kind, ...(i.state ? { state: i.state } : {}),
        published: date(i.publishedAt), summary: cut(i.summary, 240),
        ...(a ? { assessment: { importance: a.importance, relevance: a.relevance, summary: cut(a.summary, 240) } } : {}),
      };
    });
  return fit(rows, count(q.limit, 15));
}

const percent = (used: number | null, limit: number | null): number | null =>
  used === null || !limit ? null : Math.round((used / limit) * 100);

export function listServices(services: readonly ServiceView[]) {
  return fit(services.map((s) => ({
    name: s.name, provider: s.provider, plan: s.plan, renewal: s.renewal,
    meters: s.meters.map((m) => ({ label: m.label, used: m.used, limit: m.limit, unit: m.unit, percent: percent(m.used, m.limit) })),
    ...(s.lastError ? { lastError: cut(s.lastError, 200) } : {}),
  })));
}

export interface OverviewData {
  projects: readonly ProjectView[];
  tasks: readonly TaskView[] | null;            // null = the feature is off
  news: readonly NewsItemView[] | null;
  services: readonly ServiceView[] | null;
}

const some = (names: string[]) => ({ count: names.length, names: names.slice(0, 8).map((n) => cut(n, 80)) });

export function overview({ projects, tasks, news, services }: OverviewData, today: string) {
  const byStatus: Record<string, number> = {};
  for (const p of projects) byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
  return {
    today,
    projects: {
      total: projects.length, byStatus,
      missing: some(projects.filter((p) => p.missing).map((p) => p.name)),
      uncommitted: some(projects.filter((p) => !p.missing && p.dirty).map((p) => p.name)),
    },
    ...(tasks ? { tasks: {
      open: tasks.filter((t) => t.status !== "done").length,
      overdue: some(tasks.filter((t) => isOverdue(t, today)).map((t) => t.title)),
    } } : {}),
    ...(news ? { openIncidents: some(news.filter((i) => i.kind === "incident" && i.state === "open").map((i) => `${i.sourceName}: ${i.title}`)) } : {}),
    ...(services ? { metersNearOrOverLimit: some(services.flatMap((s) =>
      s.meters.filter((m) => (percent(m.used, m.limit) ?? 0) >= 80).map((m) => `${s.name}: ${m.label} ${percent(m.used, m.limit)}%`))) } : {}),
  };
}
