import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { deleteAll, deleteRecord, insertRecord, readAll, setPosition, updateRecord } from "../../electron/store/sql/tableEngine";
import { projectsDef } from "../../electron/store/mappers/projects";
import { healProject } from "../../shared/projects/record";

const db = (): DatabaseSync => { const d = new DatabaseSync(":memory:"); configure(d); migrate(d); return d; };
const count = (d: DatabaseSync, table: string, id?: string): number =>
  (d.prepare(`SELECT count(*) AS n FROM ${table}${id ? " WHERE project_id = ?" : ""}`).get(...(id ? [id] : [])) as { n: number }).n;

const rec = (n: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: n.toString(16).padStart(16, "0"), createdAt: 1000 + n, updatedAt: 2000 + n,
  ...healProject({ path: `/p/${n}`, origin: "scan", ...extra })!,
});

const full = (): Record<string, unknown> => rec(1, {
  tags: ["a", "b"], links: { repo: "https://x.dev/r", site: null, docs: "https://x.dev/d" },
  site: { client: "C", services: ["s1", "s2"], launchDate: "2026-01-02", notes: "n" },
  scan: { name: "x", dirty: false, stack: ["node", "ts"], commitDays: [["2026-01-01", 2], ["2026-01-03", 5]] },
});

describe("table engine", () => {
  it("insert then readAll returns the record", () => {
    const d = db();
    const r = full();
    insertRecord(d, projectsDef, r, 0);
    expect(readAll(d, projectsDef)).toEqual([{ ...r, links: { repo: "https://x.dev/r", docs: "https://x.dev/d" } }]);
    expect((readAll(d, projectsDef)[0].scan as { dirty: unknown }).dirty).toBe(false);
  });

  it("keeps a null dirty as null", () => {
    const d = db();
    insertRecord(d, projectsDef, rec(1), 0);
    expect((readAll(d, projectsDef)[0].scan as { dirty: unknown }).dirty).toBeNull();
  });

  it("update clears child rows", () => {
    const d = db();
    const r = full();
    insertRecord(d, projectsDef, r, 0);
    const emptied = {
      ...r, tags: [], links: { repo: null, site: null, docs: null },
      site: { client: "", hosting: "", launchDate: null, services: [], notes: "" },
      scan: { ...(r.scan as object), stack: [], commitDays: [] },
    };
    updateRecord(d, projectsDef, emptied, 0);
    for (const t of ["project_tags", "project_links", "project_services", "project_stack", "project_commit_days"]) {
      expect(count(d, t, r.id as string)).toBe(0);
    }
    const back = readAll(d, projectsDef)[0] as { tags: string[]; links: object; scan: { commitDays: unknown[]; stack: string[] } };
    expect(back.tags).toEqual([]);
    expect(back.links).toEqual({});
    expect(back.scan.commitDays).toEqual([]);
    expect(back.scan.stack).toEqual([]);
  });

  it("update does not cascade-delete other records' rows", () => {
    const d = db();
    insertRecord(d, projectsDef, { ...full() }, 0);
    insertRecord(d, projectsDef, { ...rec(2, { tags: ["t2"] }) }, 1);
    updateRecord(d, projectsDef, { ...full(), tags: ["z"], name: "renamed" }, 0);
    const [a, b] = readAll(d, projectsDef) as { tags: string[]; name: string | null }[];
    expect(a.tags).toEqual(["z"]);
    expect(a.name).toBe("renamed");
    expect(b.tags).toEqual(["t2"]);
  });

  it("deleteRecord removes child rows via CASCADE", () => {
    const d = db();
    const r = full();
    insertRecord(d, projectsDef, r, 0);
    deleteRecord(d, projectsDef, r.id as string);
    expect(count(d, "projects")).toBe(0);
    for (const t of ["project_tags", "project_links", "project_sites", "project_services", "project_scans", "project_stack", "project_commit_days"]) {
      expect(count(d, t)).toBe(0);
    }
  });

  it("readAll orders by position", () => {
    const d = db();
    insertRecord(d, projectsDef, rec(1), 2);
    insertRecord(d, projectsDef, rec(2), 0);
    insertRecord(d, projectsDef, rec(3), 1);
    expect(readAll(d, projectsDef).map((r) => r.path)).toEqual(["/p/2", "/p/3", "/p/1"]);
    setPosition(d, projectsDef, rec(1).id as string, -1);
    expect(readAll(d, projectsDef)[0].path).toBe("/p/1");
  });

  it("readAll runs one query per table", () => {
    const d = db();
    for (let i = 1; i <= 5; i++) insertRecord(d, projectsDef, rec(i, { tags: ["a"] }), i);
    const orig = d.prepare.bind(d);
    const sqls: string[] = [];
    d.prepare = ((sql: string) => { sqls.push(sql); return orig(sql); }) as typeof d.prepare;
    readAll(d, projectsDef);
    // main + 7 child tables, each queried once however many records exist
    expect(sqls.filter((s) => s.startsWith("SELECT")).length).toBe(1 + projectsDef.children.length);
  });

  it("deleteAll empties the table and its children", () => {
    const d = db();
    insertRecord(d, projectsDef, full(), 0);
    deleteAll(d, projectsDef);
    expect(count(d, "projects")).toBe(0);
    expect(count(d, "project_tags")).toBe(0);
  });
});
