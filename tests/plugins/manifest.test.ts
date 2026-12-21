import { describe, expect, it } from "vitest";
import { compatibility, healManifest, isPluginId, pluginKind, PLUGIN_LIMITS, type PluginManifest } from "../../shared/plugins";
import { fileCap } from "../../shared/plugins/limits";

const good = { manifestVersion: 1, id: "theme-pack", name: "Theme pack", version: "1.0.0", minAppVersion: "0.13.0", contributes: { themes: [] } };
const m = (over: Partial<PluginManifest>): PluginManifest => {
  const r = healManifest(good);
  if (!r.ok) throw new Error("fixture");
  return { ...r.manifest, ...over };
};
const pal = Object.fromEntries(["bg", "surface", "surface-raised", "text", "text-muted", "line", "accent", "accent-text", "accent-ink", "danger", "danger-ink", "danger-text", "success"].map((t) => [t, "#112233"]));
const theme = (id: string) => ({ id, name: id, variants: { dark: { hard: pal } } });

describe("healManifest", () => {
  it("heals a minimal data plugin", () => {
    expect(healManifest(good)).toMatchObject({ ok: true, manifest: { renderer: false, apiVersion: null, author: "", authorUrl: null, hasMainPart: false } });
  });
  it("never throws, and names the problem", () => {
    for (const raw of [null, 7, "x", [], { ...good, id: 5 }, { ...good, version: "1.0" }, { ...good, name: "" }, { ...good, manifestVersion: "1" },
      { ...good, id: "Shell" }, { ...good, id: "settings" }, { ...good, id: "tasks" }, { ...good, id: "..x" }, { ...good, id: "a" },
      { ...good, renderer: "index.js", apiVersion: 1 }, { ...good, renderer: "main.js" }]) {
      const r = healManifest(raw);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason.length).toBeGreaterThan(0);
    }
  });
  it("never throws on hostile objects", () => {
    const evil = { get id(): string { throw new Error("x"); } };
    expect(healManifest(evil).ok).toBe(false);
  });
  it("drops invalid optional fields", () => {
    const r = healManifest({ ...good, authorUrl: "http://x", description: "d".repeat(400), apiVersion: 1.5 });
    expect(r.ok && r.manifest.authorUrl).toBeNull();
    expect(r.ok && r.manifest.description.length).toBe(PLUGIN_LIMITS.description);
    expect(r.ok && r.manifest.apiVersion).toBeNull();
    const ok = healManifest({ ...good, authorUrl: "https://example.com/a" });
    expect(ok.ok && ok.manifest.authorUrl).toBe("https://example.com/a");
  });
  it("a code plugin keeps its apiVersion and kind", () => {
    const r = healManifest({ ...good, renderer: "main.js", apiVersion: 1 });
    expect(r.ok && pluginKind(r.manifest)).toBe("code");
    expect(r.ok && r.manifest.apiVersion).toBe(1);
  });
  it("`main` present sets hasMainPart; unknown contributes keys are ignored", () => {
    const r = healManifest({ ...good, main: "node.js", contributes: { themes: [], widgets: [1] } });
    expect(r).toMatchObject({ ok: true, manifest: { hasMainPart: true } });
    const n = healManifest({ ...good, contributes: 5 });
    expect(n.ok).toBe(true);
  });
  it("caps themes at 12 and drops a duplicate theme id", () => {
    const many = Array.from({ length: 20 }, (_, i) => theme(`t${i}`));
    const r = healManifest({ ...good, contributes: { themes: many } });
    expect(r.ok && r.manifest.themes.length).toBe(12);
    const d = healManifest({ ...good, contributes: { themes: [theme("a"), theme("a"), { id: "bad" }] } });
    expect(d.ok && d.manifest.themes.map((t) => t.id)).toEqual(["a"]);
  });
});

describe("compatibility", () => {
  it("checks the app, the manifest and the api", () => {
    expect(compatibility(m({ minAppVersion: "0.14.0" }), "0.13.0")).toEqual({ state: "needs-app", reason: "Needs Project Ops 0.14.0 or later." });
    expect(compatibility(m({ manifestVersion: 2 }), "0.13.0").state).toBe("needs-app");
    expect(compatibility(m({ renderer: true, apiVersion: 2 }), "0.13.0").state).toBe("needs-api");
    expect(compatibility(m({}), "0.13.0")).toEqual({ state: "ok", reason: "" });
  });
});

describe("ids and caps", () => {
  it("reserved ids cover the built-in and dev app ids", () => {
    for (const id of ["dashboard", "projects", "tasks", "resources", "styleguide", "shell", "go", "settings", "home", "app", "plugins", "features"]) expect(isPluginId(id)).toBe(false);
    expect(isPluginId("theme-pack")).toBe(true);
  });
  it("fileCap names the three files only", () => {
    expect(fileCap("manifest.json")).toBe(262144);
    expect(fileCap("main.js")).toBe(2097152);
    expect(fileCap("styles.css")).toBe(524288);
    expect(fileCap("other.txt")).toBeNull();
  });
});
