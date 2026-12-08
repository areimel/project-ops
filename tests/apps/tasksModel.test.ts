import { describe, expect, it } from "vitest";
import type { ProjectView } from "../../shared/projects/view";
import { localDayKey } from "../../shared/projects/record";
import type { TaskView } from "../../shared/tasks/tasks";
import {
  DEFAULT_FILTERS, DONE_CAP, NO_PROJECT, allTaskTags, boardColumns, capDone, dueLabel, feedTasks, FEED_CAP, undoTarget, filterTasks, filtersActive, isOverdue,
  openTaskCounts, priorityTone, projectLabel, projectOptions, projectTasks, taskCounts, tasksIntel,
} from "../../renderer/apps/tasks/tasksModel";

const P1 = "1000000000000001";
const P2 = "1000000000000002";
let n = 0;
const t = (o: Partial<TaskView> = {}): TaskView => {
  n += 1;
  return {
    id: String(n).padStart(16, "0"), createdAt: n, updatedAt: n, title: `Task ${n}`, notes: "", status: "todo",
    priority: "normal", due: null, tags: [], projectId: null, ...o,
  };
};
const proj = (id: string, name: string): ProjectView => ({ id, name }) as ProjectView;
const byId = (...ps: ProjectView[]) => new Map(ps.map((p) => [p.id, p]));

describe("filtersActive", () => {
  it("is false for the defaults and a blank query, true otherwise", () => {
    expect(filtersActive(DEFAULT_FILTERS)).toBe(false);
    expect(filtersActive({ ...DEFAULT_FILTERS, query: "   " })).toBe(false);
    expect(filtersActive({ ...DEFAULT_FILTERS, query: "a" })).toBe(true);
    expect(filtersActive({ ...DEFAULT_FILTERS, project: NO_PROJECT })).toBe(true);
    expect(filtersActive({ ...DEFAULT_FILTERS, priorities: ["high"] })).toBe(true);
  });
});

describe("projectLabel", () => {
  const map = byId(proj(P1, "Atlas"));
  it("is null without a project", () => expect(projectLabel({ projectId: null }, map)).toBeNull());
  it("gives the project's name", () => expect(projectLabel({ projectId: P1 }, map)).toEqual({ name: "Atlas", removed: false }));
  it("falls back to Project removed for an id that is not listed", () =>
    expect(projectLabel({ projectId: P2 }, map)).toEqual({ name: "Project removed", removed: true }));
});

describe("filterTasks", () => {
  const map = byId(proj(P1, "Atlas Site"));
  const a = t({ title: "Fix the nav", projectId: P1, tags: ["Front"], priority: "high" });
  const b = t({ title: "Café menu", notes: "update prices", priority: "low" });
  const c = t({ title: "Orphan", projectId: P2 });
  const all = [a, b, c];
  it("keeps everything and the order with default filters", () => expect(filterTasks(all, DEFAULT_FILTERS, map)).toEqual(all));
  it("needs every word to match, folding case and accents", () => {
    expect(filterTasks(all, { ...DEFAULT_FILTERS, query: "CAFE prices" }, map)).toEqual([b]);
    expect(filterTasks(all, { ...DEFAULT_FILTERS, query: "cafe nav" }, map)).toEqual([]);
  });
  it("searches tags and the project name, and a removed project is Project removed", () => {
    expect(filterTasks(all, { ...DEFAULT_FILTERS, query: "front" }, map)).toEqual([a]);
    expect(filterTasks(all, { ...DEFAULT_FILTERS, query: "atlas" }, map)).toEqual([a]);
    expect(filterTasks(all, { ...DEFAULT_FILTERS, query: "removed" }, map)).toEqual([c]);
  });
  it("filters by project, including none and a removed project's id", () => {
    expect(filterTasks(all, { ...DEFAULT_FILTERS, project: P1 }, map)).toEqual([a]);
    expect(filterTasks(all, { ...DEFAULT_FILTERS, project: NO_PROJECT }, map)).toEqual([b]);
    expect(filterTasks(all, { ...DEFAULT_FILTERS, project: P2 }, map)).toEqual([c]);
  });
  it("filters by priority (any of)", () => {
    expect(filterTasks(all, { ...DEFAULT_FILTERS, priorities: ["high", "low"] }, map)).toEqual([a, b]);
    expect(filterTasks(all, { ...DEFAULT_FILTERS, priorities: ["normal"] }, map)).toEqual([c]);
  });
});

describe("boardColumns, capDone, taskCounts", () => {
  it("has every status and keeps the given order", () => {
    const x = t({ status: "doing" }), y = t({ status: "backlog" }), z = t({ status: "doing" });
    const cols = boardColumns([x, y, z]);
    expect(cols).toEqual({ backlog: [y], todo: [], doing: [x, z], done: [] });
    expect(boardColumns([])).toEqual({ backlog: [], todo: [], doing: [], done: [] });
  });
  it("cuts only Done to the cap and counts what was cut", () => {
    const done = Array.from({ length: DONE_CAP + 5 }, () => t({ status: "done" }));
    const todo = t();
    const cols = boardColumns([todo, ...done]);
    const capped = capDone(cols, false);
    expect(capped.hiddenDone).toBe(5);
    expect(capped.columns.done).toEqual(done.slice(0, DONE_CAP));
    expect(capped.columns.todo).toBe(cols.todo);
    expect(capDone(cols, true)).toEqual({ columns: cols, hiddenDone: 0 });
    expect(capDone(boardColumns(done.slice(0, DONE_CAP)), false).hiddenDone).toBe(0);
  });
  it("counts per status", () => {
    expect(taskCounts([t({ status: "done" }), t({ status: "done" }), t()])).toEqual({ backlog: 0, todo: 1, doing: 0, done: 2 });
  });
});

describe("isOverdue", () => {
  const today = "2026-12-03";
  it("is true only for a date before today", () => {
    expect(isOverdue({ status: "todo", due: "2026-12-02" }, today)).toBe(true);
    expect(isOverdue({ status: "todo", due: "2026-12-03" }, today)).toBe(false);
    expect(isOverdue({ status: "todo", due: "2026-12-04" }, today)).toBe(false);
    expect(isOverdue({ status: "todo", due: "2025-12-31" }, today)).toBe(true);
    expect(isOverdue({ status: "todo", due: null }, today)).toBe(false);
  });
  it("is never true for a done task", () => expect(isOverdue({ status: "done", due: "2020-01-01" }, today)).toBe(false));
  it("turns over at the local midnight", () => {
    const lastMs = new Date(2026, 11, 3, 23, 59, 59, 999).getTime();
    const firstMs = new Date(2026, 11, 4, 0, 0, 0, 0).getTime();
    expect(isOverdue({ status: "todo", due: "2026-12-03" }, localDayKey(lastMs))).toBe(false);
    expect(isOverdue({ status: "todo", due: "2026-12-03" }, localDayKey(firstMs))).toBe(true);
  });
});

describe("dueLabel", () => {
  const today = "2026-12-03";
  it("is null without a date", () => expect(dueLabel({ status: "todo", due: null }, today)).toBeNull());
  it("says overdue in days, singular for one", () => {
    expect(dueLabel({ status: "todo", due: "2026-11-30" }, today)).toEqual({ text: "Overdue, 3 days", tone: "danger" });
    expect(dueLabel({ status: "todo", due: "2026-12-02" }, today)).toEqual({ text: "Overdue, 1 day", tone: "danger" });
  });
  it("counts days across a month and year end", () =>
    expect(dueLabel({ status: "doing", due: "2025-12-31" }, "2026-01-02")).toEqual({ text: "Overdue, 2 days", tone: "danger" }));
  it("says today, tomorrow and a date", () => {
    expect(dueLabel({ status: "todo", due: today }, today)).toEqual({ text: "Due today", tone: "accent" });
    expect(dueLabel({ status: "todo", due: "2026-12-04" }, today)).toEqual({ text: "Due tomorrow", tone: null });
    expect(dueLabel({ status: "todo", due: "2026-12-12" }, today)).toEqual({ text: "Due 12 Dec 2026", tone: null });
    expect(dueLabel({ status: "todo", due: "2027-01-05" }, today)).toEqual({ text: "Due 5 Jan 2027", tone: null });
  });
  it("never gives a done task a tone", () => {
    expect(dueLabel({ status: "done", due: "2026-11-01" }, today)).toEqual({ text: "Due 1 Nov 2026", tone: null });
    expect(dueLabel({ status: "done", due: today }, today)?.tone).toBeNull();
  });
});

describe("priorityTone", () => {
  it("marks high and low only", () => {
    expect([priorityTone("high"), priorityTone("low"), priorityTone("normal")]).toEqual(["accent", "muted", null]);
  });
});

describe("projectTasks", () => {
  it("lists one project's open tasks by status order, then done", () => {
    const d = t({ status: "done", projectId: P1 }), g = t({ status: "doing", projectId: P1 });
    const bl = t({ status: "backlog", projectId: P1 }), other = t({ projectId: P2 }), td = t({ projectId: P1 });
    expect(projectTasks([d, g, other, td, bl], P1)).toEqual([bl, td, g, d]);
    expect(projectTasks([other], P1)).toEqual([]);
  });
});

describe("tasksIntel", () => {
  const today = "2026-12-03";
  it("counts open, overdue and due today, ignoring done tasks", () => {
    const list = [
      t({ due: "2026-12-01" }), t({ status: "doing", due: "2026-12-03" }), t({ due: "2026-12-03" }), t({ due: "2027-01-01" }), t(),
      t({ status: "done", due: "2026-01-01" }), t({ status: "done", due: today }),
    ];
    expect(tasksIntel(list, today)).toEqual({ open: 5, overdue: 1, dueToday: 2 });
    expect(tasksIntel([], today)).toEqual({ open: 0, overdue: 0, dueToday: 0 });
  });
});

describe("projectOptions", () => {
  const list = [proj(P2, "zeta"), proj(P1, "Alpha")];
  it("puts All, No project, then projects by name", () => {
    expect(projectOptions(list, null)).toEqual([
      { value: "", label: "All projects" }, { value: NO_PROJECT, label: "No project" },
      { value: P1, label: "Alpha" }, { value: P2, label: "zeta" },
    ]);
  });
  it("adds Project removed for a kept id that is not listed, once", () => {
    const keep = "3000000000000003";
    const opts = projectOptions(list, keep);
    expect(opts.at(-1)).toEqual({ value: keep, label: "Project removed" });
    expect(opts).toHaveLength(5);
    expect(projectOptions(list, P1)).toHaveLength(4);
    expect(projectOptions(list, NO_PROJECT)).toHaveLength(4);
    expect(projectOptions(list, "")).toHaveLength(4);
  });
});

describe("allTaskTags", () => {
  it("is case-insensitively unique and sorted", () => {
    expect(allTaskTags([t({ tags: ["seo", "Copy"] }), t({ tags: ["SEO", "admin"] })])).toEqual(["admin", "Copy", "seo"]);
    expect(allTaskTags([])).toEqual([]);
  });
});

describe("openTaskCounts", () => {
  it("counts open tasks by project and ignores done and project-less ones", () => {
    const m = openTaskCounts([
      t({ projectId: P1 }), t({ projectId: P1, status: "doing" }), t({ projectId: P1, status: "done" }),
      t({ projectId: P2, status: "backlog" }), t({ projectId: null }),
    ]);
    expect(m.get(P1)).toBe(2);
    expect(m.get(P2)).toBe(1);
    expect(m.size).toBe(2);
  });
});

describe("feedTasks", () => {
  const today = "2026-12-03";
  const ids = (r: { shown: TaskView[] }) => r.shown.map((x) => x.title);
  it("ranks overdue, today, soon, then doing, todo, backlog", () => {
    const list = [
      t({ title: "backlog", status: "backlog" }), t({ title: "todo", status: "todo" }), t({ title: "doing", status: "doing" }),
      t({ title: "soon", due: "2026-12-10" }), t({ title: "today", due: today }),
      t({ title: "overdue new", due: "2026-12-02" }), t({ title: "overdue old", due: "2026-11-01" }),
      t({ title: "far", status: "doing", due: "2026-12-11" }),
    ];
    expect(ids(feedTasks(list, today))).toEqual(["overdue old", "overdue new", "today", "soon", "doing", "far", "todo", "backlog"]);
  });
  it("excludes done tasks", () => {
    const r = feedTasks([t({ title: "a", status: "done", due: "2020-01-01" }), t({ title: "b" })], today);
    expect(ids(r)).toEqual(["b"]);
    expect(r.more).toBe(0);
  });
  it("caps and counts the rest", () => {
    const list = Array.from({ length: FEED_CAP + 3 }, (_, i) => t({ title: `x${i}` }));
    const r = feedTasks(list, today);
    expect(r.shown).toHaveLength(FEED_CAP);
    expect(r.more).toBe(3);
    expect(feedTasks(list, today, 2).more).toBe(FEED_CAP + 1);
  });
  it("keeps board order for ties", () => {
    const list = [t({ title: "a" }), t({ title: "b" }), t({ title: "c" })];
    expect(ids(feedTasks(list, today))).toEqual(["a", "b", "c"]);
  });
});

describe("undoTarget", () => {
  it("names the next task of the same status, or null for the last", () => {
    const a = t({ status: "todo" }), b = t({ status: "doing" }), c = t({ status: "todo" });
    expect(undoTarget([a, b, c], a.id)).toEqual({ status: "todo", beforeId: c.id });
    expect(undoTarget([a, b, c], c.id)).toEqual({ status: "todo", beforeId: null });
    expect(undoTarget([a, b, c], "nope")).toBeNull();
  });
});
