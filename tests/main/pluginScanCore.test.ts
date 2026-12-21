import { describe, expect, it } from "vitest";
import {
  activeThemes, canServe, judgeEntry, reconcileRows, themePaletteFrom, toPluginView, type PluginEntry,
} from "../../electron/features/plugins/pluginScanCore";
import type { PluginRow } from "../../electron/store/pluginsCore";
import { BASE_TOKENS } from "../../shared/theme/tokens";

const pal = (c: string) => Object.fromEntries(BASE_TOKENS.map((t) => [t, c]));
const good = {
  manifestVersion: 1, id: "theme-pack", name: "Theme pack", version: "1.0.0", minAppVersion: "0.13.0", author: "A", authorUrl: "https://example.org/",
  contributes: { themes: [{ id: "sol", name: "Sol", variants: { dark: { hard: pal("#112233") }, light: { soft: pal("#445566"), hard: pal("#778899") } } }] },
};
const text = (o: unknown = good) => JSON.stringify(o);
const row = (over: Partial<PluginRow> = {}): PluginRow => ({ id: "theme-pack", enabled: true, source: "folder", version: "1.0.0", installedAt: 5, lastError: "", starting: false, codeOk: true, ...over });
const ok = () => judgeEntry("theme-pack", text(), "0.13.0");
const code = () => judgeEntry("code-one", text({ ...good, id: "code-one", renderer: "main.js", apiVersion: 1 }), "0.13.0");

describe("judgeEntry", () => {
  it("null text is damaged", () => expect(judgeEntry("x-plugin", null, "0.13.0")).toMatchObject({ state: "damaged", reason: "manifest.json is missing, too large or not a regular file." }));
  it("text over the cap is damaged", () => expect(judgeEntry("x-plugin", "x".repeat(262145), "0.13.0").state).toBe("damaged"));
  it("text that is not JSON is damaged", () => expect(judgeEntry("x-plugin", "{", "0.13.0").reason).toBe("manifest.json is not valid JSON."));
  it("wrong types are damaged with healManifest's reason", () => {
    const e = judgeEntry("x-plugin", text({ ...good, version: 5 }), "0.13.0");
    expect(e).toMatchObject({ state: "damaged", manifest: null, themes: [] });
    expect(e.reason).toContain("version");
    expect(judgeEntry("x-plugin", "[]", "0.13.0").state).toBe("damaged");
  });
  it("an id that differs from the folder name is damaged", () =>
    expect(judgeEntry("other", text(), "0.13.0").reason).toBe('The manifest\'s id "theme-pack" does not match its folder name "other".'));
  it("a good manifest is ok with its themes", () => {
    const e = ok();
    expect(e).toMatchObject({ id: "theme-pack", state: "ok", reason: "" });
    expect(e.themes).toHaveLength(1);
    expect(e.themes[0]).toMatchObject({ ref: "theme-pack.sol", pluginId: "theme-pack", name: "Sol" });
    expect(typeof e.themes[0].warnings).toBe("number");
  });
  it("a newer app requirement is needs-app", () => expect(judgeEntry("theme-pack", text(), "0.12.0")).toMatchObject({ state: "needs-app", themes: expect.any(Array) }));
  it("never throws on hostile input", () => {
    for (const t of ["null", "0", '"x"', "{\"id\":{}}", "\u0000"]) expect(() => judgeEntry("x-plugin", t, "0.13.0")).not.toThrow();
  });
});

describe("reconcileRows", () => {
  it("inserts a new folder disabled, removes a row with no folder, keeps a damaged folder's row", () => {
    const damaged = judgeEntry("dam-one", null, "0.13.0");
    const r = reconcileRows([row({ id: "gone-one" }), row({ id: "dam-one", version: "" })], [ok(), damaged], 9);
    expect(r.insert).toEqual([{ id: "theme-pack", enabled: false, source: "folder", version: "1.0.0", installedAt: 9, lastError: "", starting: false, codeOk: false }]);
    expect(r.remove).toEqual(["gone-one"]);
    expect(r.version).toEqual([]);
  });
  it("keeps the row of a plugin whose name is still in the folder (a symlink, or past the cap)", () => {
    const r = reconcileRows([row({ id: "linked-one" }), row({ id: "gone-one" })], [], 9, ["linked-one"]);
    expect(r.remove).toEqual(["gone-one"]);
  });
  it("switches off an enabled plugin that became a code plugin without consent, and only that", () => {
    const code = (id: string) => judgeEntry(id, text({ ...good, id, renderer: "main.js", apiVersion: 1 }), "0.13.0");
    const r = reconcileRows(
      [row({ id: "became-code", codeOk: false }), row({ id: "agreed-code", codeOk: true }), row({ id: "off-code", enabled: false, codeOk: false }), row()],
      [code("became-code"), code("agreed-code"), code("off-code"), ok()], 9,
    );
    expect(r.disable.map((d) => d.id)).toEqual(["became-code"]);
    expect(r.disable[0]?.lastError).toMatch(/now includes code/);
  });
  it("reports a changed version", () => {
    expect(reconcileRows([row({ version: "0.9.0" })], [ok()], 9).version).toEqual([{ id: "theme-pack", version: "1.0.0" }]);
  });
  it("does not insert a folder whose name is not a plugin id", () => {
    expect(reconcileRows([], [judgeEntry("Bad", null, "0.13.0")], 1).insert).toEqual([]);
  });
});

describe("toPluginView", () => {
  it("fills a good entry from manifest and row", () => {
    expect(toPluginView(ok(), row({ lastError: "boom", source: "community" }))).toMatchObject({
      id: "theme-pack", name: "Theme pack", version: "1.0.0", kind: "data", enabled: true, source: "community", state: "ok",
      lastError: "boom", hasAuthorUrl: true, hasMainPart: false, installedAt: 5, themes: [{ ref: "theme-pack.sol", name: "Sol" }],
    });
  });
  it("a damaged entry shows the folder as its name", () => {
    expect(toPluginView(judgeEntry("dam-one", null, "0.13.0"), row({ id: "dam-one", enabled: true }))).toMatchObject({
      name: "dam-one", version: "", kind: "data", themes: [], enabled: true, state: "damaged", hasAuthorUrl: false,
    });
  });
  it("without a row: disabled, folder source, installedAt 0", () => {
    expect(toPluginView(ok(), undefined)).toMatchObject({ enabled: false, source: "folder", lastError: "", installedAt: 0 });
  });
  it("a code plugin has kind code", () => expect(toPluginView(code(), undefined).kind).toBe("code"));
});

describe("activeThemes and themePaletteFrom", () => {
  const entries = [ok(), judgeEntry("theme-pack", text(), "0.12.0")];
  it("lists enabled, ok plugins only, none in safe mode", () => {
    expect(activeThemes([ok()], [row()], false)).toHaveLength(1);
    expect(activeThemes([ok()], [row({ enabled: false })], false)).toEqual([]);
    expect(activeThemes([ok()], [], false)).toEqual([]);
    expect(activeThemes([entries[1]], [row()], false)).toEqual([]);
    expect(activeThemes([ok()], [row()], true)).toEqual([]);
  });
  it("orders by plugin id", () => {
    const a = judgeEntry("aa-one", text({ ...good, id: "aa-one" }), "0.13.0");
    expect(activeThemes([ok(), a], [row(), row({ id: "aa-one" })], false).map((t) => t.pluginId)).toEqual(["aa-one", "theme-pack"]);
  });
  it("themePaletteFrom applies the soft/hard fallback", () => {
    expect(themePaletteFrom([ok()], [row()], false, "theme-pack.sol", "dark", "soft")?.bg).toBe("#112233");
    expect(themePaletteFrom([ok()], [row()], false, "theme-pack.sol", "light", "soft")?.bg).toBe("#445566");
  });
  it("themePaletteFrom is null when off, unknown, built-in or in safe mode", () => {
    expect(themePaletteFrom([ok()], [row({ enabled: false })], false, "theme-pack.sol", "dark", "hard")).toBeNull();
    expect(themePaletteFrom([ok()], [row()], false, "theme-pack.nope", "dark", "hard")).toBeNull();
    expect(themePaletteFrom([ok()], [row()], false, "kojima", "dark", "hard")).toBeNull();
    expect(themePaletteFrom([ok()], [row()], true, "theme-pack.sol", "dark", "hard")).toBeNull();
  });
});

describe("canServe", () => {
  const o = { restricted: false, safeMode: false };
  const r = row({ id: "code-one" });
  it("only main.js and styles.css of an enabled, ok code plugin, with Restricted mode and safe mode off", () => {
    expect(canServe(code(), r, o, "main.js")).toBe(true);
    expect(canServe(code(), r, o, "styles.css")).toBe(true);
    expect(canServe(code(), { ...r, codeOk: false }, o, "main.js")).toBe(false);   // the owner never agreed to code
  });
  it("refuses in six negative cases", () => {
    expect(canServe(code(), r, { ...o, restricted: true }, "main.js")).toBe(false);
    expect(canServe(code(), r, { ...o, safeMode: true }, "main.js")).toBe(false);
    expect(canServe(code(), row({ id: "code-one", enabled: false }), o, "main.js")).toBe(false);
    expect(canServe(ok(), row(), o, "main.js")).toBe(false);        // a data plugin
    expect(canServe(code(), r, o, "manifest.json")).toBe(false);
    expect(canServe(undefined, r, o, "main.js")).toBe(false);
    expect(canServe(code(), undefined, o, "main.js")).toBe(false);
    const nr: PluginEntry = { ...code(), state: "needs-app" };
    expect(canServe(nr, r, o, "main.js")).toBe(false);
  });
});
