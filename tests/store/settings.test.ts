import { describe, expect, it } from "vitest";
import { SETTINGS_VERSION, classifySettingsFile, defaultSettings, healSettings, healSettingsPatch } from "../../shared/settings";

describe("defaultSettings", () => {
  it("matches the contract defaults", () => {
    expect(defaultSettings()).toEqual({
      lightTheme: "kojima", darkTheme: "kojima", mode: "dark", lightContrast: "hard", darkContrast: "hard", accent: null, closeToTray: false, editor: null, terminal: null, usageRefreshHours: 6, categoryCodes: {}, newsRefreshMinutes: 30, newsStrip: true, autoScan: true, autoScanMinutes: 15, appIcon: "charcoal", updateCheck: true, updateSkippedVersion: "", features: {}, aiDefaultProfile: null, aiRoles: {}, aiNewsTriage: true, aiNewsInterests: "", aiNewsReportHour: 7,
    });
  });
});

describe("auto-scan settings", () => {
  it("keeps a boolean switch and an interval of 1 to 1440 whole minutes", () => {
    expect(healSettingsPatch({ autoScan: false, autoScanMinutes: 1 })).toEqual({ autoScan: false, autoScanMinutes: 1 });
    expect(healSettingsPatch({ autoScanMinutes: 1440 })).toEqual({ autoScanMinutes: 1440 });
    expect(healSettingsPatch({ autoScanMinutes: 45 })).toEqual({ autoScanMinutes: 45 });
  });
  it("drops a bad switch or interval", () => {
    expect(healSettingsPatch({ autoScan: "yes", autoScanMinutes: 0 })).toEqual({});
    expect(healSettingsPatch({ autoScanMinutes: 1441 })).toEqual({});
    expect(healSettingsPatch({ autoScanMinutes: 2.5 })).toEqual({});
    expect(healSettingsPatch({ autoScanMinutes: "15" })).toEqual({});
  });
  it("an old file without the keys heals to on, every 15 minutes", () => {
    expect(healSettings({ version: 1, values: { mode: "light" } })).toMatchObject({ autoScan: true, autoScanMinutes: 15 });
  });
});

describe("app icon setting", () => {
  it("keeps a known icon id and drops anything else", () => {
    expect(healSettingsPatch({ appIcon: "light" })).toEqual({ appIcon: "light" });
    expect(healSettingsPatch({ appIcon: "blue" })).toEqual({});
    expect(healSettingsPatch({ appIcon: 2 })).toEqual({});
  });
  it("an old file without the key heals to charcoal", () => {
    expect(healSettings({ version: 1, values: {} }).appIcon).toBe("charcoal");
  });
});

describe("healSettings", () => {
  it("keeps valid contrasts and heals others to hard", () => {
    expect(healSettings({ lightContrast: "soft", darkContrast: "medium" }))
      .toEqual({ ...defaultSettings(), lightContrast: "soft", darkContrast: "hard" });
    expect(healSettingsPatch({ lightContrast: 3, darkContrast: "soft" })).toEqual({ darkContrast: "soft" });
  });
  it("garbage gives defaults", () => {
    for (const raw of [undefined, null, 4, "x", [], {}]) expect(healSettings(raw)).toEqual(defaultSettings());
  });
  it("reads the stored envelope", () => {
    const raw = { version: SETTINGS_VERSION, values: { theme: "kojima", mode: "light", accent: "#AABBCC", closeToTray: true } };
    expect(healSettings(raw)).toEqual({
      lightTheme: "kojima", darkTheme: "kojima", mode: "light", lightContrast: "hard", darkContrast: "hard", accent: "#aabbcc", closeToTray: true, editor: null, terminal: null, usageRefreshHours: 6, categoryCodes: {}, newsRefreshMinutes: 30, newsStrip: true, autoScan: true, autoScanMinutes: 15, appIcon: "charcoal", updateCheck: true, updateSkippedVersion: "", features: {}, aiDefaultProfile: null, aiRoles: {}, aiNewsTriage: true, aiNewsInterests: "", aiNewsReportHour: 7,
    });
  });
  it("heals each key on its own and fills the rest", () => {
    expect(healSettings({ version: 1, values: { theme: "nope", mode: "light", accent: "red" } }))
      .toEqual({ ...defaultSettings(), mode: "light" });
  });
  it("an old theme id (blueprint, graphite, kraft) heals to kojima", () => {
    for (const theme of ["blueprint", "graphite", "kraft"]) {
      expect(healSettings({ version: 1, values: { theme, mode: "light" } })).toEqual({ ...defaultSettings(), mode: "light" });
    }
  });
  it("a wrong-version envelope gives defaults, a bad version too", () => {
    const values = { theme: "kojima", mode: "light" };
    expect(healSettings({ version: SETTINGS_VERSION + 1, values })).toEqual(defaultSettings());
    expect(healSettings({ version: "1", values })).toEqual(defaultSettings());
    expect(healSettings({ values })).toEqual(defaultSettings());
  });
  it("also accepts bare values (an import bundle)", () => {
    expect(healSettings({ theme: "kojima", mode: "light" }).mode).toBe("light");
  });
});

describe("classifySettingsFile", () => {
  it("tells usable, newer and damaged files apart", () => {
    expect(classifySettingsFile({ version: 1, values: { theme: "kojima" } })).toBe("ok");
    expect(classifySettingsFile({ theme: "kojima" })).toBe("ok");
    expect(classifySettingsFile({ version: SETTINGS_VERSION + 1, values: {} })).toBe("newer");
    for (const raw of [null, 4, "x", [], { version: 1 }, { values: {} }, { version: "1", values: {} }, { version: 1, values: 7 }]) {
      expect(classifySettingsFile(raw), JSON.stringify(raw)).toBe("damaged");
    }
  });
});

describe("healSettingsPatch", () => {
  it("keeps valid keys only", () => {
    expect(healSettingsPatch({ lightTheme: "kojima", mode: "light", nope: 1, closeToTray: true })).toEqual({
      lightTheme: "kojima", mode: "light", closeToTray: true,
    });
  });
  it("a legacy theme heals into both per-mode themes and is not output itself", () => {
    const out = healSettingsPatch({ theme: "kojima" });
    expect(out).toEqual({ lightTheme: "kojima", darkTheme: "kojima" });
    expect("theme" in out).toBe(false);
  });
  it("the new keys win over a legacy theme only where they are valid", () => {
    expect(healSettingsPatch({ theme: "kojima", lightTheme: "kojima", darkTheme: "nope" })).toEqual({ lightTheme: "kojima", darkTheme: "kojima" });
    expect(healSettingsPatch({ theme: "nope", lightTheme: "kojima", darkTheme: 4 })).toEqual({ lightTheme: "kojima" });
  });
  it("unknown per-mode themes are dropped", () => {
    expect(healSettingsPatch({ lightTheme: "x", darkTheme: null })).toEqual({});
  });
  it("drops invalid values", () => {
    expect(healSettingsPatch({ lightTheme: "x", mode: "auto", accent: "#12345", closeToTray: 1 })).toEqual({});
  });
  it("accent: valid hex is lower-cased, null clears, anything else is dropped", () => {
    expect(healSettingsPatch({ accent: "#ABCDEF" })).toEqual({ accent: "#abcdef" });
    expect(healSettingsPatch({ accent: null })).toEqual({ accent: null });
    expect(healSettingsPatch({ accent: "#abc" })).toEqual({});
    expect(healSettingsPatch({ accent: "javascript:1" })).toEqual({});
  });
  it("editor and terminal: a table id or null, anything else is dropped", () => {
    expect(healSettingsPatch({ editor: "zed", terminal: "kitty" })).toEqual({ editor: "zed", terminal: "kitty" });
    expect(healSettingsPatch({ editor: null, terminal: null })).toEqual({ editor: null, terminal: null });
    expect(healSettingsPatch({ editor: "kitty", terminal: "zed" })).toEqual({});
    expect(healSettingsPatch({ editor: "rm -rf /", terminal: 3 })).toEqual({});
  });
  it("an older file without editor and terminal heals them to null", () => {
    const s = healSettings({ version: 1, values: { theme: "kojima", mode: "light" } });
    expect(s.editor).toBeNull();
    expect(s.terminal).toBeNull();
    expect(healSettings({ version: 1, values: { editor: "vscode", terminal: "ghostty" } })).toMatchObject({ editor: "vscode", terminal: "ghostty" });
  });
  it("non-objects give an empty patch", () => {
    for (const raw of [undefined, null, 1, "x", []]) expect(healSettingsPatch(raw)).toEqual({});
  });
});

describe("categoryCodes setting", () => {
  it("defaults to empty and heals through healCategoryCodes", () => {
    expect(defaultSettings().categoryCodes).toEqual({});
    expect(healSettingsPatch({ categoryCodes: { " Clients ": "cx", bad: "toolong" } })).toEqual({ categoryCodes: { clients: "CX" } });
    expect(healSettingsPatch({ categoryCodes: {} })).toEqual({ categoryCodes: {} });
    for (const bad of [null, "x", [], 3]) expect(healSettingsPatch({ categoryCodes: bad })).toEqual({});
  });
});

describe("features setting", () => {
  it("defaults to no overrides", () => {
    expect(defaultSettings().features).toEqual({});
  });
  it("keeps known boolean overrides and drops the rest", () => {
    expect(healSettingsPatch({ features: { tasks: false, x: true } })).toEqual({ features: { tasks: false } });
  });
  it("drops a value that is not an object", () => {
    expect(healSettingsPatch({ features: "x" })).not.toHaveProperty("features");
  });
});
