import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createCollection } from "../../electron/store/collectionCore";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { createSqlIo } from "../../electron/store/sql/sqlIo";
import { FIXTURE_DEFS, FIXTURE_MIGRATION, tasks } from "./fixtures";

function setup(newer = false) {
  const db = new DatabaseSync(":memory:");
  configure(db);
  migrate(db, [FIXTURE_MIGRATION]);
  const flag = { newer };
  const io = () => createSqlIo({ db: () => db, def: FIXTURE_DEFS.tasks, version: 1, newer: () => flag.newer });
  return { db, flag, io, open: () => createCollection(tasks, io()) };
}
const stableForTest = (v: unknown): string => JSON.stringify(v);
const changes = (db: DatabaseSync): number => (db.prepare("SELECT total_changes() AS n").get() as { n: number }).n;

describe("sql io", () => {
  it("unchanged write touches no rows", () => {
    const { db, open } = setup();
    const c = open();
    c.create({ title: "a" });
    c.create({ title: "b" });
    const again = open();                       // fresh snapshot from the table
    const before = changes(db);
    again.replaceAll(again.list());
    expect(changes(db)).toBe(before);
  });

  it("an update of one of 2000 records serialises only a handful of records", () => {
    const { db, flag } = setup();
    let calls = 0;
    const counting = () => createSqlIo({
      db: () => db, def: FIXTURE_DEFS.tasks, version: 1, newer: () => flag.newer,
      stringify: (v) => { calls += 1; return stableForTest(v); },
    });
    const c = createCollection(tasks, counting());
    c.replaceAll(Array.from({ length: 2000 }, (_, i) => ({ title: `t${i}` })));
    const target = c.list()[1500];
    calls = 0;
    c.update(target.id, { title: "changed" });
    expect(calls).toBeLessThanOrEqual(5);
    expect(createCollection(tasks, createSqlIo({ db: () => db, def: FIXTURE_DEFS.tasks, version: 1, newer: () => false })).get(target.id)?.title).toBe("changed");
  });

  it("order-only change persists positions", () => {
    const { open } = setup();
    const c = open();
    const [a, b, d] = ["a", "b", "c"].map((title) => c.create({ title }));
    c.reorder([d.id, a.id, b.id]);
    expect(open().list().map((r) => r.id)).toEqual([d.id, a.id, b.id]);
  });

  it("restore at index persists order", () => {
    const { open } = setup();
    const c = open();
    const [a, b, d] = ["a", "b", "c"].map((title) => c.create({ title }));
    const removed = c.remove(b.id);
    c.restore(removed.record, removed.index);
    expect(open().list().map((r) => r.id)).toEqual([a.id, b.id, d.id]);
    c.restore({ title: "z" }, 0);
    expect(open().list().map((r) => r.title)).toEqual(["z", "a", "b", "c"]);
  });

  it("replaceAll of 2000 records writes in one transaction under 2 s", () => {
    const { db, open } = setup();
    const c = open();
    const raw = Array.from({ length: 2000 }, (_, i) => ({ title: `t${i}`, due: null }));
    let begins = 0;
    const exec = db.exec.bind(db);
    db.exec = (sql: string) => { if (sql.startsWith("BEGIN")) begins++; return exec(sql); };
    const t0 = performance.now();
    c.replaceAll(raw);
    const ms = performance.now() - t0;
    db.exec = exec;
    expect(begins).toBe(1);
    expect(ms).toBeLessThan(2000);
    expect(open().list()).toHaveLength(2000);
  });

  it("a failed write throws and keeps the old state", () => {
    const { db, open } = setup();
    const c = open();
    const a = c.create({ title: "a" });
    db.exec("DROP TABLE fixture_tasks");
    expect(() => c.create({ title: "b" })).toThrow(/^Could not save your tasks: /);
    expect(c.list()).toEqual([a]);
  });

  it("a failed write leaves the diff snapshot as it was", () => {
    const { db, open } = setup();
    const c = open();
    const a = c.create({ title: "a" });
    db.exec("ALTER TABLE fixture_tasks RENAME TO hold");
    expect(() => c.create({ title: "b" })).toThrow("Could not save");
    db.exec("ALTER TABLE hold RENAME TO fixture_tasks");
    c.create({ title: "c" });                  // b was never stored, so it is inserted fresh with a
    expect(open().list().map((r) => r.title)).toEqual(["a", "c"]);
    expect(open().list()[0].id).toBe(a.id);
  });

  it("newer() true makes list() throw the newer message", () => {
    const { open } = setup(true);
    expect(() => open().list()).toThrow("These tasks were saved by a newer version of the app. Update the app to open them.");
  });
});
