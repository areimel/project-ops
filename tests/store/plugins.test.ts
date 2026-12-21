import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  clearPluginsIn, deletePluginRowIn, disableAllPluginsIn, getPluginDataIn, getPluginRowIn, isRestrictedIn, listPluginRowsIn, patchPluginRowIn,
  setPluginDataIn, setRestrictedIn, upsertPluginRowIn, type PluginRow,
} from "../../electron/store/pluginsCore";
import { configure, getMeta, migrate, setMeta, userVersion } from "../../electron/store/sql/dbCore";

function setup(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  configure(db); migrate(db);
  return db;
}
const row = (id: string, over: Partial<PluginRow> = {}): PluginRow => ({
  id, enabled: false, source: "folder", version: "1.0.0", installedAt: 1000, lastError: "", starting: false, codeOk: false, ...over,
});

describe("plugin storage", () => {
  it("migration 006 creates plugins and plugin_data", () => {
    const db = setup();
    expect(userVersion(db)).toBeGreaterThanOrEqual(6);
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["plugins", "plugin_data"]));
  });

  it("round-trips codeOk and patches it", () => {
    const db = setup();
    upsertPluginRowIn(db, row("code-one"));
    expect(getPluginRowIn(db, "code-one")?.codeOk).toBe(false);
    patchPluginRowIn(db, "code-one", { codeOk: true });
    expect(getPluginRowIn(db, "code-one")?.codeOk).toBe(true);
    upsertPluginRowIn(db, row("code-one", { codeOk: false }));
    expect(listPluginRowsIn(db)[0]?.codeOk).toBe(false);
  });

  it("disable all switches enabled rows off, clears start marks, and keeps data, codeOk and errors", () => {
    const db = setup();
    upsertPluginRowIn(db, row("on-one", { enabled: true, codeOk: true, lastError: "kept", starting: true }));
    upsertPluginRowIn(db, row("on-two", { enabled: true }));
    upsertPluginRowIn(db, row("off-one"));
    setPluginDataIn(db, "on-one", '{"a":1}', 5);
    expect(disableAllPluginsIn(db)).toBe(2);
    const rows = listPluginRowsIn(db);
    expect(rows.every((r) => !r.enabled && !r.starting)).toBe(true);
    expect(rows.find((r) => r.id === "on-one")).toMatchObject({ codeOk: true, lastError: "kept" });
    expect(getPluginDataIn(db, "on-one")).toBe('{"a":1}');
    expect(disableAllPluginsIn(db)).toBe(0);
  });

  it("restricted is on with no value, on with '1', off only with '0'", () => {
    const db = setup();
    expect(isRestrictedIn(db)).toBe(true);
    setRestrictedIn(db, false);
    expect(getMeta(db, "plugins_restricted")).toBe("0");
    expect(isRestrictedIn(db)).toBe(false);
    setRestrictedIn(db, true);
    expect(getMeta(db, "plugins_restricted")).toBe("1");
    setMeta(db, "plugins_restricted", "garbage");
    expect(isRestrictedIn(db)).toBe(true);
  });

  it("lists by id, gets one, patches and reports a missing row", () => {
    const db = setup();
    upsertPluginRowIn(db, row("zeta"));
    upsertPluginRowIn(db, row("alpha", { enabled: true, source: "community", starting: true, lastError: "x" }));
    expect(listPluginRowsIn(db).map((r) => r.id)).toEqual(["alpha", "zeta"]);
    expect(getPluginRowIn(db, "alpha")).toEqual(row("alpha", { enabled: true, source: "community", starting: true, lastError: "x" }));
    expect(getPluginRowIn(db, "nope")).toBeNull();
    expect(patchPluginRowIn(db, "zeta", { enabled: true, lastError: "boom", installedAt: 5 })).toBe(true);
    expect(getPluginRowIn(db, "zeta")).toEqual(row("zeta", { enabled: true, lastError: "boom", installedAt: 5 }));
    expect(patchPluginRowIn(db, "nope", { enabled: true })).toBe(false);
  });

  it("upsert keeps the plugin's data; delete takes it", () => {
    const db = setup();
    upsertPluginRowIn(db, row("alpha"));
    setPluginDataIn(db, "alpha", '{"a":1}', 10);
    upsertPluginRowIn(db, row("alpha", { version: "2.0.0" }));
    expect(getPluginRowIn(db, "alpha")?.version).toBe("2.0.0");
    expect(getPluginDataIn(db, "alpha")).toBe('{"a":1}');
    setPluginDataIn(db, "alpha", '{"a":2}', 11);
    expect(getPluginDataIn(db, "alpha")).toBe('{"a":2}');
    deletePluginRowIn(db, "alpha");
    expect(getPluginDataIn(db, "alpha")).toBeNull();
    expect(db.prepare("SELECT count(*) AS n FROM plugin_data").get()).toEqual({ n: 0 });
  });

  it("clearPlugins empties both tables and puts Restricted mode back on", () => {
    const db = setup();
    upsertPluginRowIn(db, row("alpha"));
    setPluginDataIn(db, "alpha", "{}", 1);
    setRestrictedIn(db, false);
    clearPluginsIn(db);
    expect(listPluginRowsIn(db)).toEqual([]);
    expect(db.prepare("SELECT count(*) AS n FROM plugin_data").get()).toEqual({ n: 0 });
    expect(getMeta(db, "plugins_restricted")).toBeNull();
    expect(isRestrictedIn(db)).toBe(true);
  });

  it("CHECKs refuse a bad source, enabled 2 and a 501-character last_error", () => {
    const db = setup();
    expect(() => upsertPluginRowIn(db, row("alpha", { source: "other" as never }))).toThrow();
    expect(() => upsertPluginRowIn(db, row("alpha", { lastError: "x".repeat(501) }))).toThrow();
    expect(() => db.prepare("INSERT INTO plugins (id, enabled, installed_at) VALUES ('beta', 2, 1)").run()).toThrow();
  });
});
