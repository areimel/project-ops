import { describe, expect, it } from "vitest";
import { PLUGIN_PROJECT_KEYS, PLUGIN_TASK_KEYS, toPluginProject, toPluginTask } from "../../renderer/plugins/apiModel";
import type { ProjectView } from "../../shared/projects/view";
import type { TaskView } from "../../shared/tasks/tasks";

const project = {
  id: "1000000000000001", createdAt: 1, updatedAt: 2, serialNo: 3, serial: "CL-0003", name: "Atlas", description: null, category: "Client",
  tags: ["a"], status: "active", pinned: true, missing: false, origin: "scan", site: { client: "X" }, links: { repo: "https://x.example/" },
  folder: "~/a", branch: "main", lastCommitAt: 5, commitDays: [{ day: "2026-01-01", count: 1 }], dirty: false, stack: ["node"], scannedAt: 9,
  lastOpenedAt: 8, overrides: { name: null, description: null, links: {} }, detected: { name: "atlas", description: null, repo: null },
} as unknown as ProjectView;

const task: TaskView = {
  id: "4000000000000001", createdAt: 1, updatedAt: 2, title: "T", notes: "n", status: "todo", priority: "high", due: "2027-01-01", tags: ["x"], projectId: null,
};

describe("plugin data mappers", () => {
  it("a project has exactly the declared keys and none of the app's internals", () => {
    const out = toPluginProject(project);
    expect(Object.keys(out).sort()).toEqual([...PLUGIN_PROJECT_KEYS].sort());
    for (const k of ["overrides", "detected", "links", "site", "commitDays", "serialNo", "origin", "lastOpenedAt", "scannedAt"]) expect(out).not.toHaveProperty(k);
  });

  it("a task has exactly the declared keys", () => {
    expect(Object.keys(toPluginTask(task)).sort()).toEqual([...PLUGIN_TASK_KEYS].sort());
  });

  it("arrays are copies, so a plugin cannot change the app's data", () => {
    const p = toPluginProject(project);
    p.tags.push("hack"); p.stack.length = 0;
    expect(project.tags).toEqual(["a"]);
    expect(project.stack).toEqual(["node"]);
    const t = toPluginTask(task);
    t.tags.push("hack");
    expect(task.tags).toEqual(["x"]);
    expect(toPluginProject(project)).not.toBe(toPluginProject(project));
  });
});
