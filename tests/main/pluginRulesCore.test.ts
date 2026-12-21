import { describe, expect, it } from "vitest";
import { STARTING_TEXT, activationPatch, enableStep, encodePluginData, safeModeFrom, startupPaletteFrom, sweepStarting } from "../../electron/features/plugins/pluginRulesCore";
import { judgeEntry } from "../../electron/features/plugins/pluginScanCore";
import type { PluginRow } from "../../electron/store/pluginsCore";
import { BASE_TOKENS } from "../../shared/theme/tokens";

const pal = (c: string) => Object.fromEntries(BASE_TOKENS.map((t) => [t, c]));
const base = { manifestVersion: 1, id: "theme-pack", name: "T", version: "1.0.0", minAppVersion: "0.13.0" };
const withThemes = { ...base, contributes: { themes: [{ id: "sol", name: "Sol", variants: { dark: { hard: pal("#112233") } } }] } };
const row = (over: Partial<PluginRow> = {}): PluginRow => ({ id: "theme-pack", enabled: true, source: "folder", version: "1.0.0", installedAt: 5, lastError: "", starting: false, codeOk: true, ...over });
const entry = (o: unknown = base, folder = "theme-pack", app = "0.13.0") => judgeEntry(folder, JSON.stringify(o), app);
const codeEntry = () => entry({ ...base, id: "code-one", renderer: "main.js", apiVersion: 1 }, "code-one");
const free = { restricted: false, safeMode: false };

describe("safeModeFrom", () => {
  it("reads the flag or the variable", () => {
    expect(safeModeFrom(["a", "--safe-mode"], {})).toBe(true);
    expect(safeModeFrom([], { APP_SAFE_MODE: "1" })).toBe(true);
    expect(safeModeFrom([], { APP_SAFE_MODE: "0" })).toBe(false);
    expect(safeModeFrom(["--safe"], {})).toBe(false);
  });
});

describe("enableStep", () => {
  it("safe mode refuses everything", () => {
    const text = "Plugins are off for this run (safe mode). Restart without safe mode to change them.";
    expect(enableStep(entry(), true, { restricted: false, safeMode: true })).toEqual({ kind: "refuse", text });
    expect(enableStep(entry(), false, { restricted: false, safeMode: true })).toEqual({ kind: "refuse", text });
  });
  it("code plugin: refused while restricted, asks otherwise", () => {
    expect(enableStep(codeEntry(), true, { restricted: true, safeMode: false })).toEqual({ kind: "refuse", text: "Turn Restricted mode off first: code plugins cannot run while it is on." });
    expect(enableStep(codeEntry(), true, free)).toEqual({ kind: "ask" });
  });
  it("data plugin sets, also while restricted; disabling sets", () => {
    expect(enableStep(entry(), true, { restricted: true, safeMode: false })).toEqual({ kind: "set" });
    expect(enableStep(codeEntry(), false, { restricted: true, safeMode: false })).toEqual({ kind: "set" });
    expect(enableStep(undefined, false, free)).toEqual({ kind: "set" });
  });
  it("damaged and needs-app are refused with the reason", () => {
    const d = judgeEntry("dam-one", null, "0.13.0");
    expect(enableStep(d, true, free)).toEqual({ kind: "refuse", text: `This plugin cannot be switched on: ${d.reason}` });
    expect(enableStep(entry(base, "theme-pack", "0.12.0"), true, free)).toMatchObject({ kind: "refuse" });
  });
  it("an unknown plugin is refused", () => expect(enableStep(undefined, true, free)).toMatchObject({ kind: "refuse" }));
});

describe("activationPatch", () => {
  it("start sets starting; ok clears it and lastError", () => {
    expect(activationPatch(row(), "start", "")).toEqual({ starting: true });
    expect(activationPatch(row({ starting: true, lastError: "x" }), "ok", "")).toEqual({ starting: false, lastError: "" });
  });
  it("failed disables with the message cut to 500", () => {
    const p = activationPatch(row({ starting: true }), "failed", "x".repeat(900));
    expect(p).toMatchObject({ enabled: false, starting: false });
    expect(p?.lastError).toHaveLength(500);
    expect(activationPatch(row(), "failed", "")?.lastError).not.toBe("");
  });
  it("ignores a plugin that is not enabled or has no row", () => {
    expect(activationPatch(row({ enabled: false }), "start", "")).toBeNull();
    expect(activationPatch(undefined, "failed", "x")).toBeNull();
  });
});

describe("sweepStarting", () => {
  it("disables every row still starting", () => {
    const r = sweepStarting([row({ id: "aa-one", starting: true }), row({ id: "bb-two" })]);
    expect(r).toEqual([{ id: "aa-one", patch: { enabled: false, starting: false, lastError: STARTING_TEXT } }]);
    expect(STARTING_TEXT).toBe("This plugin did not finish starting last time, so it was switched off.");
  });
});

describe("encodePluginData", () => {
  it("encodes JSON", () => expect(encodePluginData({ a: [1, "b", null] })).toBe('{"a":[1,"b",null]}'));
  it("refuses what is not JSON", () => {
    const cyc: Record<string, unknown> = {}; cyc.self = cyc;
    for (const v of [undefined, () => 1, cyc, 10n, Symbol("s")]) expect(() => encodePluginData(v)).toThrow("This value cannot be saved: it is not JSON.");
  });
  it("refuses over 1 MB", () => {
    expect(() => encodePluginData("x".repeat(1048576 - 2))).not.toThrow();
    expect(() => encodePluginData("x".repeat(1048576 - 1))).toThrow("This plugin's data is over 1 MB, so it was not saved.");
  });
});

describe("startupPaletteFrom", () => {
  const text = JSON.stringify(withThemes);
  const o = { safeMode: false, appVersion: "0.13.0" };
  it("returns the palette, with the soft/hard fallback", () => {
    expect(startupPaletteFrom("theme-pack.sol", text, row(), o, "dark", "hard")?.bg).toBe("#112233");
    expect(startupPaletteFrom("theme-pack.sol", text, row(), o, "dark", "soft")?.bg).toBe("#112233");
    expect(startupPaletteFrom("theme-pack.sol", text, row(), o, "light", "hard")).toBeNull();
  });
  it("null in safe mode, when disabled or without a row, for a built-in ref, an unknown theme, a bad manifest", () => {
    expect(startupPaletteFrom("theme-pack.sol", text, row(), { ...o, safeMode: true }, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("theme-pack.sol", text, row({ enabled: false }), o, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("theme-pack.sol", text, undefined, o, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("kojima", text, row(), o, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("theme-pack.nope", text, row(), o, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("theme-pack.sol", null, row(), o, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("theme-pack.sol", "{", row(), o, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("theme-pack.sol", text, row(), { ...o, appVersion: "0.12.0" }, "dark", "hard")).toBeNull();
    expect(startupPaletteFrom("..x.y", text, row(), o, "dark", "hard")).toBeNull();
  });
});
