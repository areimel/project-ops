import { describe, expect, it } from "vitest";
import {
  TOOL_BUDGET, findProjects, fit, getProject, listNews, listProjects, listServices, listTasks, overview, toolNames,
} from "../../electron/features/ai/modules/chat/toolData";
import type { NewsItemView } from "../../shared/news/items";
import type { ProjectView } from "../../shared/projects/view";
import type { TaskView } from "../../shared/tasks/tasks";
import type { ServiceView } from "../../shared/usage/services";

const NOW = new Date(2026, 11, 22, 12).getTime();
const project = (n: number, over: Partial<ProjectView> = {}): ProjectView => ({
  id: n.toString(16).padStart(16, "0"), createdAt: 0, updatedAt: 0, serialNo: n, serial: `CL-${String(n).padStart(4, "0")}`,
  name: `site-${n}`, description: "d".repeat(2000), category: "Clients", tags: [], status: "active", pinned: false,
  missing: false, origin: "scan", site: { client: "", hosting: "", launchDate: null, services: [], notes: "n".repeat(4000) },
  links: { repo: "https://github.com/a/b", site: null, docs: null }, folder: "~/work/x", branch: "main", lastCommitAt: NOW,
  commitDays: [["2026-12-20", 3], ["2026-11-30", 2]], dirty: false, stack: ["react"], scannedAt: null, lastOpenedAt: null,
  overrides: {} as ProjectView["overrides"], detected: {} as ProjectView["detected"], ...over,
});
const task = (title: string, over: Partial<TaskView> = {}): TaskView => ({
  id: "a".repeat(16), createdAt: 0, updatedAt: 0, title, notes: "", status: "todo", priority: "normal", due: null,
  tags: [], projectId: null, ...over,
});
const item = (id: string, over: Partial<NewsItemView> = {}): NewsItemView => ({
  id, sourceId: "s", sourceName: "GitHub", title: id, summary: "s".repeat(500), kind: "release", state: null,
  publishedAt: NOW, hasLink: true, ...over,
});
const size = (x: unknown) => JSON.stringify(x).length;

describe("toolNames", () => {
  it("offers a tool only while its feature is on", () => {
    expect(toolNames({ tasks: false, news: false, usage: false })).toEqual(["list_projects", "get_project", "app_overview"]);
    expect(toolNames({ tasks: true, news: true, usage: true }))
      .toEqual(["list_projects", "get_project", "list_tasks", "list_news", "list_services", "app_overview"]);
  });
});

describe("caps", () => {
  it("says when a list was cut", () => {
    expect(fit([1, 2, 3], 2)).toEqual({ total: 3, items: [1, 2], truncated: true });
    expect(fit([1])).toEqual({ total: 1, items: [1] });
  });

  it("keeps every result within the budget", () => {
    const many = Array.from({ length: 200 }, (_, i) => project(i + 1, { tags: ["a", "b"] }));
    const tasks = many.map((p) => task("t".repeat(200), { projectId: p.id, notes: "n".repeat(500), due: "2026-01-01" }));
    const all = [
      listProjects(many, tasks, { limit: 100 }),
      listTasks(tasks, many, { limit: 100 }, "2026-12-22"),
      listNews(many.map((p) => item(p.name)), [], { limit: 100 }, NOW),
      overview({ projects: many.map((p) => ({ ...p, missing: true })), tasks, news: [], services: [] }, "2026-12-22"),
      getProject(many, tasks.map((t) => ({ ...t, projectId: many[0].id })), many[0].id, NOW),
    ];
    for (const result of all) expect(size(result)).toBeLessThan(TOOL_BUDGET);
    expect(all[0]).toMatchObject({ total: 200, truncated: true });
  });
});

describe("projects", () => {
  const list = [project(1, { name: "atlas" }), project(2, { name: "atlas-two", pinned: true, status: "paused" })];

  it("filters and orders, and counts open tasks only with Tasks on", () => {
    const tasks = [task("a", { projectId: list[0].id }), task("b", { projectId: list[0].id, status: "done" })];
    expect(listProjects(list, tasks, {}).items.map((p) => [p.name, p.openTasks])).toEqual([["atlas-two", 0], ["atlas", 1]]);
    expect(listProjects(list, null, { status: "paused" }).items).toHaveLength(1);
    expect(listProjects(list, null, {}).items[0]).not.toHaveProperty("openTasks");
    expect(listProjects(list, null, { query: "two react", stack: "React", category: "clients" }).total).toBe(1);
  });

  it("finds by id, serial, number or name", () => {
    for (const want of [list[0].id, "cl-0001", "0001", "Atlas"]) expect(findProjects(list, want)).toEqual([list[0]]);
    expect(findProjects(list, "atl")).toHaveLength(2);
    expect(findProjects(list, "")).toEqual([]);
  });

  it("describes one project, or says why not", () => {
    expect(getProject(list, null, "atlas", NOW)).toMatchObject({
      serial: "CL-0001", commits: { last7Days: 3, last30Days: 5, last90Days: 5 }, links: { repo: "https://github.com/a/b" },
    });
    expect(getProject(list, null, "atl", NOW)).toHaveProperty("matches");
    expect(getProject(list, null, "zzz", NOW)).toHaveProperty("error");
  });
});

describe("tasks, news, services, overview", () => {
  const tasks = [task("late", { due: "2026-12-01" }), task("done", { status: "done", due: "2026-12-01" }), task("later")];

  it("lists open tasks, soonest due first", () => {
    expect(listTasks(tasks, [], {}, "2026-12-22").items.map((t) => t.title)).toEqual(["late", "later"]);
    expect(listTasks(tasks, [], { overdueOnly: true }, "2026-12-22").items).toMatchObject([{ title: "late", overdue: true }]);
    expect(listTasks(tasks, [], { status: "done" }, "2026-12-22").total).toBe(1);
    expect(listTasks(tasks, [], { dueBefore: "2026-12-10" }, "2026-12-22").total).toBe(1);
  });

  it("puts open incidents first and adds the assessment", () => {
    const items = [item("new"), item("old", { kind: "incident", state: "open", publishedAt: NOW - 90 * 86_400_000 })];
    const assessed = [{ itemId: "new", relevance: 90, importance: "alert" as const, reason: "r", summary: "why", assessedAt: 0 }];
    const out = listNews(items, assessed, {}, NOW);
    expect(out.items.map((i) => i.title)).toEqual(["old", "new"]);
    expect(out.items[1]).toMatchObject({ assessment: { importance: "alert", relevance: 90, summary: "why" } });
    expect(listNews(items, [], { sinceDays: 7 }, NOW).total).toBe(1);
    expect(listNews(items, [], { openOnly: true }, NOW).total).toBe(1);
  });

  it("gives meters as percent and never a token flag", () => {
    const service = {
      id: "x", name: "GH", provider: "github", plan: "Free", renewal: null, lastError: null, hasToken: true,
      meters: [{ key: "m", label: "Minutes", unit: "min", period: "month", used: 1800, limit: 2000, source: "live", fetchedAt: null }],
    } as unknown as ServiceView;
    expect(listServices([service]).items[0].meters[0].percent).toBe(90);
    expect(JSON.stringify(listServices([service]))).not.toMatch(/token/i);
    expect(overview({ projects: [], tasks: null, news: null, services: [service] }, "2026-12-22"))
      .toMatchObject({ metersNearOrOverLimit: { count: 1 } });
  });

  it("is near a limit exactly when the Resources screen says so, not by the rounded percent", () => {
    const service = { name: "S", meters: [{ label: "M", used: 1590, limit: 2000 }] } as unknown as ServiceView;   // 79.5 %
    expect(overview({ projects: [], tasks: null, news: null, services: [service] }, "2026-12-22"))
      .toMatchObject({ metersNearOrOverLimit: { count: 0 } });
  });

  it("counts what needs attention, leaving out features that are off", () => {
    const out = overview({ projects: [project(1, { dirty: true }), project(2, { missing: true })], tasks, news: null, services: null }, "2026-12-22");
    expect(out).toMatchObject({ projects: { total: 2, missing: { count: 1 }, uncommitted: { count: 1 } }, tasks: { open: 2, overdue: { count: 1 } } });
    expect(out).not.toHaveProperty("openIncidents");
  });
});
