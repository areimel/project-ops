import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createCollection } from "../../electron/store/collectionCore";
import { importLegacy } from "../../electron/store/legacyImportCore";
import { MIGRATIONS } from "../../electron/store/migrations";
import { TABLE_DEFS } from "../../electron/store/mappers";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { createSqlIo } from "../../electron/store/sql/sqlIo";
import { readAll } from "../../electron/store/sql/tableEngine";
import { isObject } from "../../shared/collections/heal";
import type { CollectionSpec } from "../../shared/collections/base";
import { projectSpec } from "../../shared/projects/record";

// A tiny spec whose finalize numbers records without `n` (max + 1, in list order).
interface Item { label: string; n: number | null }
const numbering: CollectionSpec<Item> = {
  name: "items", version: 1, max: 100,
  heal: (raw) => (isObject(raw) ? { label: String(raw.label ?? ""), n: typeof raw.n === "number" ? raw.n : null } : null),
  finalize: (items) => {
    let max = Math.max(0, ...items.map((i) => i.n ?? 0));
    if (items.every((i) => i.n !== null)) return items;
    return items.map((i) => (i.n === null ? { ...i, n: ++max } : i));
  },
};
const envelope = (items: unknown[]) => ({ version: 1, items });

describe("collection finalize", () => {
  it("runs on load", () => {
    const c = createCollection(numbering, { read: () => envelope([{ label: "a", n: 4 }, { label: "b" }]) });
    expect(c.list().map((i) => i.n)).toEqual([4, 5]);
  });

  it("runs on create and returns the record as committed", () => {
    const writes: unknown[][] = [];
    const c = createCollection(numbering, { write: (e) => { writes.push(e.items); } });
    const a = c.create({ label: "a" });
    expect(a.n).toBe(1);
    expect((writes[0] as Item[])[0].n).toBe(1);
    expect(c.create({ label: "b" }).n).toBe(2);
  });

  it("runs on replaceAll and the write sees the finalized list", () => {
    const writes: Item[][] = [];
    const c = createCollection(numbering, { write: (e) => { writes.push(e.items as Item[]); } });
    c.replaceAll([{ label: "x" }, { label: "y", n: 9 }]);
    expect(c.list().map((i) => i.n)).toEqual([10, 9]);
    expect(writes[0].map((i) => i.n)).toEqual([10, 9]);
  });

  it("update keeps the number; restore returns the finalized record", () => {
    const c = createCollection(numbering, {});
    const a = c.create({ label: "a" });
    c.create({ label: "b" });
    expect(c.update(a.id, { label: "a2" }).n).toBe(1);
    const { record, index } = c.remove(a.id);
    expect(c.restore(record, index).n).toBe(1);
    expect(c.restore({ label: "fresh" }, 0).n).toBe(3);
  });

  it("a failed write leaves the previous state", () => {
    let fail = false;
    const c = createCollection(numbering, { write: () => { if (fail) throw new Error("disk"); } });
    c.create({ label: "a" });
    fail = true;
    expect(() => c.create({ label: "b" })).toThrow(/Could not save/);
    expect(c.list()).toHaveLength(1);
  });
});

describe("project serials in the store", () => {
  const memory = (): DatabaseSync => { const d = new DatabaseSync(":memory:"); configure(d); return d; };
  const open = (db: DatabaseSync) =>
    createCollection(projectSpec, createSqlIo({ db: () => db, def: TABLE_DEFS.projects, version: 1, newer: () => false }));

  it("migration 004 backfills by created_at then position", () => {
    const db = memory();
    migrate(db, MIGRATIONS.slice(0, 3));
    const ins = db.prepare("INSERT INTO projects (id, created_at, updated_at, position, path, origin, missing, hidden, category, status, pinned) VALUES (?, ?, 1, ?, ?, 'scan', 0, 0, '', 'active', 0)");
    ins.run("000000000000000a", 300, 0, "/a");
    ins.run("000000000000000b", 100, 1, "/b");
    ins.run("000000000000000c", 100, 2, "/c");
    ins.run("000000000000000d", 200, 3, "/d");
    migrate(db);
    const rows = db.prepare("SELECT path, serial FROM projects ORDER BY path").all();
    expect(rows).toEqual([{ path: "/a", serial: 4 }, { path: "/b", serial: 1 }, { path: "/c", serial: 2 }, { path: "/d", serial: 3 }]);
    expect(open(db).list().map((p) => [p.path, p.serialNo])).toEqual([["/a", 4], ["/b", 1], ["/c", 2], ["/d", 3]]);
  });

  it("a created project is numbered, and the number survives a reopen", () => {
    const db = memory();
    migrate(db);
    const c = open(db);
    const a = c.create({ path: "/p/a" });
    const b = c.create({ path: "/p/b" });
    expect([a.serialNo, b.serialNo]).toEqual([1, 2]);
    c.remove(a.id);
    expect(c.create({ path: "/p/c" }).serialNo).toBe(3);   // a number is never reused while the record is not deleted
    expect(open(db).list().map((p) => p.serialNo)).toEqual([2, 3]);
  });

  it("the legacy import numbers projects", () => {
    const db = memory();
    migrate(db);
    const file = envelope([
      { id: "0000000000000002", createdAt: 21, updatedAt: 22, path: "/root/b" },
      { id: "0000000000000003", createdAt: 31, updatedAt: 32, path: "/root/a" },
    ]);
    importLegacy(db, [{ name: "projects", spec: projectSpec as never, read: () => file }], null);
    expect(readAll(db, TABLE_DEFS.projects).map((p) => p.serialNo)).toEqual([1, 2]);
  });
});
