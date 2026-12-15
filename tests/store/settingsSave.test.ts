import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, type Settings } from "../../shared/settings";

// The settings store with its database rows faked: a write or a clear can be made to fail.
const state = vi.hoisted(() => ({ rows: undefined as unknown, writeThrows: false, clearThrows: false, writes: 0 }));
vi.mock("electron", () => ({ BrowserWindow: { getAllWindows: () => [] }, nativeTheme: { themeSource: "system", shouldUseDarkColors: true } }));
vi.mock("../../electron/features/logger", () => ({ log: { warn: () => undefined, error: () => undefined, info: () => undefined } }));
vi.mock("../../electron/store/db", () => ({ getDb: () => ({}), isDbNewer: () => false }));
vi.mock("../../electron/store/legacyImport", () => ({ isLegacyNewer: () => false }));
vi.mock("../../electron/store/sql/settingsRows", () => ({
  readSettingsRows: () => state.rows,
  writeSettingsRows: (_db: unknown, s: Settings) => {
    if (state.writeThrows) throw new Error("SQLITE_FULL: database or disk is full");
    state.writes += 1; state.rows = { version: 1, values: s };
  },
  clearSettingsRows: () => { if (state.clearThrows) throw new Error("SQLITE_BUSY"); state.rows = undefined; },
}));

type Store = typeof import("../../electron/store/settings");
let store: Store;

beforeEach(async () => {
  vi.resetModules();   // a fresh in-memory `current` per test
  Object.assign(state, { rows: undefined, writeThrows: false, clearThrows: false, writes: 0 });
  store = await import("../../electron/store/settings");
});

describe("updateSettings", () => {
  it("saves, then changes the settings and tells the listeners", () => {
    const seen: Settings[] = [];
    store.onSettingsChanged((s) => seen.push(s));
    expect(store.updateSettings({ autoScan: false }).autoScan).toBe(false);
    expect(store.getSettings().autoScan).toBe(false);
    expect(state.writes).toBe(1);
    expect(seen).toHaveLength(1);
  });

  it("a failed save throws an owner-readable error and changes nothing", () => {
    const seen: Settings[] = [];
    store.onSettingsChanged((s) => seen.push(s));
    state.writeThrows = true;
    expect(() => store.updateSettings({ autoScan: false })).toThrow(/settings could not be saved/i);
    expect(store.getSettings()).toEqual(defaultSettings());
    expect(seen).toHaveLength(0);
  });

  it("a patch that changes nothing writes nothing", () => {
    store.updateSettings({ autoScan: true });
    expect(state.writes).toBe(0);
  });
});

describe("resetSettings", () => {
  it("a failed clear throws and keeps the settings as they were", () => {
    store.updateSettings({ autoScanMinutes: 5 });
    state.clearThrows = true;
    expect(() => store.resetSettings()).toThrow(/settings could not be reset/i);
    expect(store.getSettings().autoScanMinutes).toBe(5);
  });

  it("a good clear goes back to the defaults", () => {
    store.updateSettings({ autoScanMinutes: 5 });
    expect(store.resetSettings()).toEqual(defaultSettings());
    expect(state.rows).toBeUndefined();
  });
});
