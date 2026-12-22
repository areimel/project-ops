import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { configure, getMeta, migrate, setMeta, transaction } from "../../electron/store/sql/dbCore";
import { openStore } from "../../electron/store/sql/dbOpen";
import { MIGRATIONS } from "../../electron/store/migrations";

const TABLES = [
  "meta", "settings", "scan_roots", "projects", "project_tags", "project_links", "project_sites", "project_services",
  "project_scans", "project_stack", "project_commit_days", "resource_links", "tasks", "task_tags", "services", "service_meters", "service_tokens", "news_sources", "news_items", "plugins", "plugin_data",
  "ai_profiles", "ai_profile_keys", "ai_conversations", "ai_messages", "news_assessments", "ai_reports",
];
const names = (db: DatabaseSync): string[] =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((r) => r.name);
const version = (db: DatabaseSync): number => (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
const memory = (): DatabaseSync => { const db = new DatabaseSync(":memory:"); configure(db); return db; };

const dirs: string[] = [];
const tmp = (): string => { const d = mkdtempSync(join(tmpdir(), "po-db-")); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

const NOW = 1700000000000;
const opts = (warnings: string[] = []) => ({ now: () => NOW, warn: (m: string) => { warnings.push(m); } });

describe("path uniqueness", () => {
  it("no UNIQUE on scan_roots.path or projects.path, plain index on projects.path", () => {
    const db = memory();
    migrate(db);
    const sql = (db.prepare("SELECT group_concat(sql, ' ') AS s FROM sqlite_master WHERE tbl_name IN ('scan_roots','projects')").get() as { s: string }).s;
    expect(sql).not.toMatch(/UNIQUE/i);
    expect(sql).toMatch(/INDEX projects_path ON projects\(path\)/);
  });
});

describe("migrate", () => {
  it("sets user_version to MIGRATIONS.length and creates every table", () => {
    const db = memory();
    expect(migrate(db)).toEqual({ newer: false });
    expect(version(db)).toBe(MIGRATIONS.length);
    expect(names(db).sort()).toEqual([...TABLES].sort());
  });

  it("migrate twice is a no-op", () => {
    const db = memory();
    migrate(db);
    setMeta(db, "k", "v");
    expect(migrate(db)).toEqual({ newer: false });
    expect(version(db)).toBe(MIGRATIONS.length);
    expect(getMeta(db, "k")).toBe("v");
  });

  it("foreign_key_check is empty", () => {
    const db = memory();
    migrate(db);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("user_version above the last migration returns newer and creates nothing", () => {
    const db = memory();
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 5}`);
    expect(migrate(db)).toEqual({ newer: true });
    expect(names(db)).toEqual([]);
    expect(version(db)).toBe(MIGRATIONS.length + 5);
  });

  it("applies pending migrations in order, each in its own transaction", () => {
    const db = memory();
    const list = [
      { version: 1, name: "a", sql: "CREATE TABLE a(x)" },
      { version: 2, name: "b", sql: "CREATE TABLE b(x); INSERT INTO nope VALUES (1)" },
    ];
    expect(() => migrate(db, list)).toThrow();
    expect(version(db)).toBe(1);
    expect(names(db)).toEqual(["a"]);
  });
});

describe("transaction", () => {
  it("rolls back on throw and nests", () => {
    const db = memory();
    migrate(db);
    expect(() => transaction(db, () => { setMeta(db, "a", "1"); throw new Error("boom"); })).toThrow("boom");
    expect(getMeta(db, "a")).toBeNull();
    const out = transaction(db, () => {
      setMeta(db, "a", "1");
      return transaction(db, () => { setMeta(db, "b", "2"); return 7; });
    });
    expect(out).toBe(7);
    expect(getMeta(db, "a")).toBe("1");
    expect(getMeta(db, "b")).toBe("2");
    expect(() => transaction(db, () => { transaction(db, () => setMeta(db, "c", "3")); throw new Error("x"); })).toThrow("x");
    expect(getMeta(db, "c")).toBeNull();
    expect(transaction(db, () => 1)).toBe(1);   // depth counter was reset
  });
});

describe("meta", () => {
  it("round trips and overwrites", () => {
    const db = memory();
    migrate(db);
    expect(getMeta(db, "x")).toBeNull();
    setMeta(db, "x", "1");
    setMeta(db, "x", "2");
    expect(getMeta(db, "x")).toBe("2");
  });
});

describe("openStore", () => {
  it("creates a missing file and migrates it", () => {
    const path = join(tmp(), "a.db");
    const { db, newer } = openStore(path, opts());
    expect(newer).toBe(false);
    expect(version(db)).toBe(MIGRATIONS.length);
    db.close();
    expect(existsSync(path)).toBe(true);
  });

  it("on a garbage file quarantines it and opens fresh", () => {
    const dir = tmp();
    const path = join(dir, "a.db");
    writeFileSync(path, "not a db");
    const warnings: string[] = [];
    const { db, newer } = openStore(path, opts(warnings));
    expect(newer).toBe(false);
    expect(names(db).sort()).toEqual([...TABLES].sort());
    db.close();
    const moved = `${path}.unreadable-${NOW}`;
    expect(readFileSync(moved, "utf8")).toBe("not a db");
    expect(readdirSync(dir).sort()).toEqual(["a.db", "a.db.unreadable-" + NOW, "a.db-wal", "a.db-shm"].filter((n) => existsSync(join(dir, n))).sort());
    expect(warnings.length).toBe(1);
  });

  it("on a newer file opens read-only", () => {
    const path = join(tmp(), "a.db");
    const seed = new DatabaseSync(path);
    seed.exec(`CREATE TABLE t(x); PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    seed.close();
    const { db, newer } = openStore(path, opts());
    expect(newer).toBe(true);
    expect(() => db.exec("INSERT INTO t VALUES (1)")).toThrow();
    expect(version(db)).toBe(MIGRATIONS.length + 1);
    db.close();
  });
});

describe("schema CHECKs", () => {
  const id = "0123456789abcdef";
  it("rejects status 'nope'", () => {
    const db = memory();
    migrate(db);
    const ins = (status: string) => db.prepare(
      "INSERT INTO projects(id,created_at,updated_at,position,path,origin,status) VALUES (?,?,?,?,?,?,?)",
    ).run(id, 1, 1, 0, "/a", "manual", status);
    expect(() => ins("nope")).toThrow();
    expect(() => ins("paused")).not.toThrow();
  });

  it("cascades child rows from their own parent only", () => {
    const db = memory();
    migrate(db);
    db.prepare("INSERT INTO projects(id,created_at,updated_at,position,path,origin) VALUES (?,?,?,?,?,?)").run(id, 1, 1, 0, "/a", "scan");
    db.prepare("INSERT INTO project_tags(project_id,position,tag) VALUES (?,?,?)").run(id, 0, "x");
    db.prepare("INSERT INTO tasks(id,created_at,updated_at,position,title,project_id) VALUES (?,?,?,?,?,?)").run("fedcba9876543210", 1, 1, 0, "t", id);
    db.prepare("DELETE FROM projects WHERE id=?").run(id);
    expect(db.prepare("SELECT count(*) AS n FROM project_tags").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT count(*) AS n FROM tasks").get()).toEqual({ n: 1 });   // reference column, not a FK
  });

  it("rejects a bad id and a zero commit count", () => {
    const db = memory();
    migrate(db);
    expect(() => db.prepare("INSERT INTO scan_roots(id,created_at,updated_at,position,path) VALUES ('short',1,1,0,'/a')").run()).toThrow();
    db.prepare("INSERT INTO projects(id,created_at,updated_at,position,path,origin) VALUES (?,?,?,?,?,?)").run(id, 1, 1, 0, "/a", "scan");
    expect(() => db.prepare("INSERT INTO project_commit_days(project_id,day,count) VALUES (?,'2026-01-01',0)").run(id)).toThrow();
  });

  it("migration 002 drops notes: a version 1 database with notes rows migrates cleanly", () => {
    expect(MIGRATIONS.at(-1)?.version).toBe(MIGRATIONS.length);
    expect(MIGRATIONS[1].name).toBe("drop_notes");
    const db = memory();
    db.exec("BEGIN");
    db.exec(MIGRATIONS[0].sql);
    db.exec("PRAGMA user_version = 1");
    db.exec("COMMIT");
    db.prepare("INSERT INTO notes(id,created_at,updated_at,position,kind,text,done) VALUES (?,1,1,0,'todo','x',0)").run("0123456789abcdef");
    expect(migrate(db)).toEqual({ newer: false });
    expect(version(db)).toBe(MIGRATIONS.length);
    expect(names(db)).not.toContain("notes");
  });
});
