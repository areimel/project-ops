import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ dir: "", importThrows: false, errors: [] as string[], imports: 0 }));
vi.mock("electron", () => ({ app: { getPath: () => state.dir } }));
vi.mock("../../electron/features/logger", () => ({
  log: { warn: () => undefined, error: (_s: string, m: string) => { state.errors.push(m); }, info: () => undefined },
}));
vi.mock("../../electron/store/legacyImport", () => ({
  runLegacyImport: () => { state.imports += 1; if (state.importThrows) throw new Error("import failed"); },
}));

type Db = typeof import("../../electron/store/db");
let db: Db;

beforeEach(async () => {
  vi.resetModules();   // a fresh `closed` flag per test
  db = await import("../../electron/store/db");
  state.dir = mkdtempSync(join(tmpdir(), "po-life-")); state.importThrows = false; state.errors = []; state.imports = 0;
});
afterEach(() => { db.closeDb(); rmSync(state.dir, { recursive: true, force: true }); });

describe("db lifecycle", () => {
  it("getDb and isDbNewer throw after closeDb instead of reopening", () => {
    db.getDb();
    db.closeDb();
    expect(() => db.getDb()).toThrow("The database is closed");
    expect(() => db.isDbNewer()).toThrow("The database is closed");
  });

  it("resetNewerDb reopens deliberately", () => {
    db.getDb();
    db.resetNewerDb();
    expect(() => db.getDb()).not.toThrow();
  });

  it("a failing legacy import is logged and the database still opens", () => {
    state.importThrows = true;
    expect(() => db.getDb()).not.toThrow();
    expect(state.errors.length).toBe(1);
    expect(db.getDb()).toBeDefined();
    expect(state.imports).toBe(1);
  });
});
