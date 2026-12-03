import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { insertRecord, readAll } from "../../electron/store/sql/tableEngine";
import { PARENT_FIRST, TABLE_DEFS } from "../../electron/store/mappers";
import { projectSpec } from "../../shared/projects/record";
import { rootSpec } from "../../shared/projects/roots";
import { resourceLinkSpec } from "../../shared/resources/links";
import { noteSpec } from "../../shared/notes/notes";
import { taskSpec } from "../../shared/tasks/tasks";
import type { CollectionSpec } from "../../shared/collections/base";

const SPECS: Record<string, CollectionSpec<unknown>> = {
  projects: projectSpec, "project-roots": rootSpec, "resource-links": resourceLinkSpec,
  "dashboard-notes": noteSpec, tasks: taskSpec,
} as Record<string, CollectionSpec<unknown>>;

const ID = (n: number): string => n.toString(16).padStart(16, "0");

/** heal(readAll(insert(heal(raw)))) must equal heal(raw), with id and stamps untouched. */
function roundTrip(name: string, raws: unknown[]): void {
  const db = new DatabaseSync(":memory:");
  configure(db); migrate(db);
  const spec = SPECS[name];
  const def = TABLE_DEFS[name];
  const healed = raws.map((raw) => spec.heal(raw) as object);
  healed.forEach((f, i) => insertRecord(db, def, { id: ID(i + 1), createdAt: 5 + i, updatedAt: 9 + i, ...f }, i));
  const back = readAll(db, def);
  expect(back.length).toBe(healed.length);
  back.forEach((r, i) => {
    const { id, createdAt, updatedAt, ...rest } = r;
    expect({ id, createdAt, updatedAt }).toEqual({ id: ID(i + 1), createdAt: 5 + i, updatedAt: 9 + i });
    expect(spec.heal(rest)).toEqual(healed[i]);
  });
}

const days = (n: number): [string, number][] =>
  Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), (i % 7) + 1]);
const url2048 = "https://example.com/" + "a".repeat(2048 - 20);
const multiline = Array.from({ length: 4000 }, (_, i) => (i % 40 === 39 ? "\n" : "é")).join("");

describe("table definitions", () => {
  it("has a def for every spec in PARENT_FIRST", () => {
    expect([...PARENT_FIRST].sort()).toEqual(Object.keys(TABLE_DEFS).sort());
  });

  it("projects: minimal, empty site and scan, null links", () => {
    roundTrip("projects", [{ path: "/p/min" }, { path: "/p/e", site: {}, scan: {}, links: { repo: null, site: null, docs: null } }]);
  });

  it("projects: full record with 400 commit days, emoji tags, long note and 2048-char URLs", () => {
    roundTrip("projects", [{
      path: "/p/full", origin: "scan", rootId: ID(7), missing: true, hidden: true, name: "Näme 🚀", description: "d é",
      category: "Cat", status: "paused", pinned: true, lastOpenedAt: 1700000000000,
      tags: Array.from({ length: 20 }, (_, i) => `tag🦀${i}`),
      links: { repo: url2048, site: "https://a.dev/", docs: null },
      site: { client: "Cl", hosting: "H", launchDate: "2026-02-03", services: ["s", "t 🛠"], notes: multiline },
      scan: { name: "n", description: "x", repoUrl: url2048, branch: "feat/ü", lastCommitAt: 1, dirty: true, stack: ["node", "ts"], scannedAt: 2, commitDays: days(400) },
    }, { path: "/p/clean", scan: { dirty: false } }]);
  });

  it("projects: a non-array commitDays heals to empty and round-trips", () => {
    roundTrip("projects", [{ path: "/p/x", scan: { commitDays: "bad" } }]);
  });

  it("roots, resource links, notes", () => {
    roundTrip("project-roots", [{ path: "/r/one" }, { path: "/r/two" }]);
    roundTrip("resource-links", [
      { name: "N 🚀", url: url2048, group: "Grp" }, { name: "plain", url: "https://a.dev/", group: "" },
    ]);
    roundTrip("dashboard-notes", [
      { kind: "note", text: multiline.slice(0, 2000) }, { kind: "todo", text: "t", done: true }, { kind: "todo", text: "x" },
    ]);
  });

  it("tasks: multi-line 4000-char notes, emoji tags, a projectId that matches no project", () => {
    roundTrip("tasks", [
      { title: "T 🚀", notes: multiline, status: "doing", priority: "high", due: "2026-12-31", tags: ["🔥", "b"], projectId: ID(999) },
      { title: "bare" },
    ]);
  });

  it("task keeps an unmatched projectId as given", () => {
    const db = new DatabaseSync(":memory:");
    configure(db); migrate(db);
    insertRecord(db, TABLE_DEFS.tasks, { id: ID(1), createdAt: 1, updatedAt: 1, ...taskSpec.heal({ title: "t", projectId: ID(42) })! }, 0);
    expect(readAll(db, TABLE_DEFS.tasks)[0].projectId).toBe(ID(42));
  });
});
