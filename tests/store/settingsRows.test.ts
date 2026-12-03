import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { clearSettingsRows, readSettingsRows, writeSettingsRows } from "../../electron/store/sql/settingsRows";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { classifySettingsFile, defaultSettings, healSettings, SETTINGS_VERSION } from "../../shared/settings";

const memory = (): DatabaseSync => {
  const db = new DatabaseSync(":memory:");
  configure(db);
  migrate(db);
  return db;
};

describe("settings rows", () => {
  it("round trip", () => {
    const db = memory();
    const s = { ...defaultSettings(), mode: "light" as const, accent: "#ff6600", closeToTray: true, editor: null };
    writeSettingsRows(db, s, SETTINGS_VERSION);
    const read = readSettingsRows(db);
    expect(read).toBeDefined();
    expect(read?.version).toBe(SETTINGS_VERSION);
    expect(healSettings({ version: read?.version, values: read?.values })).toEqual(s);
  });

  it("unknown keys in rows are healed away", () => {
    const db = memory();
    writeSettingsRows(db, defaultSettings(), SETTINGS_VERSION);
    db.prepare("INSERT INTO settings(key, value) VALUES (?, ?)").run("junk", JSON.stringify("x"));
    const read = readSettingsRows(db);
    expect(read?.values).toHaveProperty("junk");
    expect(classifySettingsFile({ version: read?.version, values: read?.values })).toBe("ok");
    expect(healSettings({ version: read?.version, values: read?.values })).not.toHaveProperty("junk");
    expect(healSettings({ version: read?.version, values: read?.values })).toEqual(defaultSettings());
  });

  it("a newer settings_version classifies as newer", () => {
    expect(classifySettingsFile({ version: SETTINGS_VERSION + 1, values: {} })).toBe("newer");
  });

  it("clear empties", () => {
    const db = memory();
    writeSettingsRows(db, defaultSettings(), SETTINGS_VERSION);
    clearSettingsRows(db);
    expect(readSettingsRows(db)).toBeUndefined();
  });

  it("empty db reads undefined", () => {
    expect(readSettingsRows(memory())).toBeUndefined();
  });
});
