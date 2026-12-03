import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { importLegacy, planNewerReset, planRenames, resetLegacyNewerFiles, type LegacySource } from "../../electron/store/legacyImportCore";
import { TABLE_DEFS } from "../../electron/store/mappers";
import { configure, getMeta, migrate } from "../../electron/store/sql/dbCore";
import { readAll } from "../../electron/store/sql/tableEngine";
import { readSettingsRows } from "../../electron/store/sql/settingsRows";
import { noteSpec } from "../../shared/notes/notes";
import { projectSpec } from "../../shared/projects/record";
import { rootSpec } from "../../shared/projects/roots";
import { resourceLinkSpec } from "../../shared/resources/links";
import { taskSpec } from "../../shared/tasks/tasks";
import type { CollectionSpec } from "../../shared/collections/base";

const memory = (): DatabaseSync => { const d = new DatabaseSync(":memory:"); configure(d); migrate(d); return d; };
const env = (spec: CollectionSpec<never>, items: unknown[]) => ({ version: spec.version, items });
const id = (n: number): string => n.toString(16).padStart(16, "0");

const files = (): Record<string, unknown> => ({
  "project-roots": env(rootSpec as never, [{ id: id(1), createdAt: 11, updatedAt: 12, path: "/root" }]),
  projects: env(projectSpec as never, [
    { id: id(2), createdAt: 21, updatedAt: 22, path: "/root/b", origin: "scan", tags: ["x"], name: "B" },
    { id: id(3), createdAt: 31, updatedAt: 32, path: "/root/a", origin: "scan", name: "A" },
  ]),
  "resource-links": env(resourceLinkSpec as never, [{ id: id(4), createdAt: 41, updatedAt: 42, name: "N", url: "https://n.dev/", group: "" }]),
  "dashboard-notes": env(noteSpec as never, [{ id: id(5), createdAt: 51, updatedAt: 52, kind: "note", text: "hi", done: false }]),
  tasks: env(taskSpec as never, [{ id: id(6), createdAt: 61, updatedAt: 62, title: "T" }]),
});

const specs: Record<string, CollectionSpec<unknown>> = {
  "project-roots": rootSpec as never, projects: projectSpec as never, "resource-links": resourceLinkSpec as never,
  "dashboard-notes": noteSpec as never, tasks: taskSpec as never,
};
// Deliberately not in parent order, to prove the importer sorts.
const sources = (data: Record<string, unknown>, log: string[] = []): LegacySource[] =>
  ["tasks", "projects", "dashboard-notes", "resource-links", "project-roots"].map((name) => ({
    name, spec: specs[name],
    read: () => { log.push(name); const v = data[name]; if (v instanceof Error) throw v; return v; },
  }));

describe("legacy import", () => {
  it("imports all five in parent order with ids and timestamps kept", () => {
    const db = memory();
    const log: string[] = [];
    const r = importLegacy(db, sources(files(), log), null);
    expect(log).toEqual(["project-roots", "projects", "resource-links", "dashboard-notes", "tasks"]);
    expect(r.imported).toEqual(log);
    const projects = readAll(db, TABLE_DEFS.projects);
    expect(projects.map((p) => [p.id, p.createdAt, p.updatedAt])).toEqual([[id(2), 21, 22], [id(3), 31, 32]]);
    expect(readAll(db, TABLE_DEFS["project-roots"])[0]).toMatchObject({ id: id(1), createdAt: 11, updatedAt: 12 });
    expect(readAll(db, TABLE_DEFS.tasks)).toHaveLength(1);
    expect(getMeta(db, "legacy:projects")).not.toBeNull();
  });

  it("second run imports nothing", () => {
    const db = memory();
    importLegacy(db, sources(files()), null);
    const r = importLegacy(db, sources(files()), null);
    expect(r).toEqual({ imported: [], newer: [], damaged: [], missing: [], skipped: [] });
    expect(readAll(db, TABLE_DEFS.projects)).toHaveLength(2);
  });

  it("newer source is not marked and reported", () => {
    const db = memory();
    const data = { ...files(), tasks: { version: 99, items: [] } };
    const r = importLegacy(db, sources(data), null);
    expect(r.newer).toEqual(["tasks"]);
    expect(r.imported).not.toContain("tasks");
    expect(getMeta(db, "legacy:tasks")).toBeNull();
    expect(getMeta(db, "legacy:projects")).not.toBeNull();
  });

  it("damaged source is marked and reported", () => {
    const db = memory();
    const data = { ...files(), tasks: new SyntaxError("bad json"), "dashboard-notes": "junk" };
    delete (data as Record<string, unknown>)["resource-links"];
    const r = importLegacy(db, sources(data), null);
    expect(r.damaged.sort()).toEqual(["dashboard-notes", "tasks"]);
    expect(r.missing).toEqual(["resource-links"]);
    expect(getMeta(db, "legacy:tasks")).not.toBeNull();
    expect(getMeta(db, "legacy:resource-links")).not.toBeNull();
    expect(readAll(db, TABLE_DEFS.tasks)).toEqual([]);
  });

  it("two projects with the same path both import", () => {
    const db = memory();
    const dup = env(projectSpec as never, [
      { id: id(2), createdAt: 1, updatedAt: 1, path: "/same", origin: "scan" },
      { id: id(3), createdAt: 1, updatedAt: 1, path: "/same", origin: "manual" },
    ]);
    const r = importLegacy(db, sources({ projects: dup }), null);
    expect(r.imported).toEqual(["projects"]);
    expect(readAll(db, TABLE_DEFS.projects)).toHaveLength(2);
  });

  it("an I/O error is skipped: not stamped, not renamed, retried next time; a parse error is damaged", () => {
    const db = memory();
    const eacces = Object.assign(new Error("denied"), { code: "EACCES" });
    const r = importLegacy(db, sources({ ...files(), tasks: eacces, "dashboard-notes": new SyntaxError("bad") }), { read: () => { throw eacces; } });
    expect(r.skipped.sort()).toEqual(["settings", "tasks"]);
    expect(r.damaged).toEqual(["dashboard-notes"]);
    expect(getMeta(db, "legacy:tasks")).toBeNull();
    expect(getMeta(db, "legacy:settings")).toBeNull();
    expect(getMeta(db, "legacy:dashboard-notes")).not.toBeNull();
    const plan = planRenames(r, 5).map((p) => p.from);
    expect(plan).not.toContain("tasks.json");
    expect(plan).not.toContain("settings.json");
    const again = importLegacy(db, sources(files()), null);
    expect(again.imported).toContain("tasks");
  });

  it("reset of newer files: plan, rename, stamp and clear", () => {
    const db = memory();
    expect(planNewerReset(new Set(["tasks", "projects"]), 9)).toEqual([
      { name: "tasks", from: "tasks.json", to: "tasks.json.newer-9" },
      { name: "projects", from: "projects.json", to: "projects.json.newer-9" },
    ]);
    const newer = new Set(["tasks", "projects"]);
    const moved: string[] = [];
    const warned: string[] = [];
    resetLegacyNewerFiles(db, newer, 9, (from, to) => {
      if (from === "projects.json") throw new Error("busy");
      moved.push(`${from}>${to}`);
    }, (m) => warned.push(m));
    expect(moved).toEqual(["tasks.json>tasks.json.newer-9"]);
    expect(warned).toHaveLength(1);
    expect(getMeta(db, "legacy:tasks")).not.toBeNull();
    expect(getMeta(db, "legacy:projects")).not.toBeNull();
    expect(newer.size).toBe(0);
  });

  it("a throw mid-import rolls back every collection and sets no marker", () => {
    const db = memory();
    const list = sources(files());
    expect(() => importLegacy(db, list.map((s) => (s.name === "tasks" ? { ...s, spec: tasksBoom() } : s)), null)).toThrow();
    expect(readAll(db, TABLE_DEFS["project-roots"])).toEqual([]);
    expect(readAll(db, TABLE_DEFS.projects)).toEqual([]);
    expect(db.prepare("SELECT count(*) AS n FROM meta WHERE key LIKE 'legacy:%'").get()).toEqual({ n: 0 });
  });

  it("marker set before renames; rename failure still marks", () => {
    const db = memory();
    const r = importLegacy(db, sources({ ...files(), tasks: new SyntaxError("x") }), { read: () => ({ version: 1, values: { mode: "light" } }) });
    // the marker exists as soon as importLegacy returns, i.e. before any rename is planned or tried
    expect(getMeta(db, "legacy:projects")).not.toBeNull();
    const plan = planRenames(r, 1234);
    expect(plan).toContainEqual({ from: "projects.json", to: "projects.json.migrated-1234" });
    expect(plan).toContainEqual({ from: "tasks.json", to: "tasks.json.unreadable-1234" });
    expect(plan).toContainEqual({ from: "settings.json", to: "settings.json.migrated-1234" });
    expect(plan).toHaveLength(6);
    // renames that never happen change nothing: a second run does not import again
    expect(importLegacy(db, sources(files()), { read: () => ({ version: 1, values: {} }) }).imported).toEqual([]);
    expect(readAll(db, TABLE_DEFS.projects)).toHaveLength(2);
  });

  it("settings imported", () => {
    const db = memory();
    const r = importLegacy(db, [], { read: () => ({ version: 1, values: { mode: "light", accent: "#ff6600" } }) });
    expect(r.imported).toEqual(["settings"]);
    expect(readSettingsRows(db)?.values).toMatchObject({ mode: "light", accent: "#ff6600" });
    expect(getMeta(db, "legacy:settings")).not.toBeNull();
  });
});

function tasksBoom(): CollectionSpec<unknown> {
  return { ...(taskSpec as CollectionSpec<unknown>), heal: () => { throw new Error("boom"); } };
}
