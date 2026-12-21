import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTRASTS, MODES } from "../../shared/theme";
import { checkPalette, softBelowHard } from "../../shared/theme/contrastRules";
import { contrastWarnings, healManifest, pluginKind, type PluginManifest, type PluginThemeDef } from "../../shared/plugins";
import { pluginThemeReport } from "../../scripts/lib/pluginThemeCheck";

const raw = JSON.parse(readFileSync("plugins/theme-pack/manifest.json", "utf8"));
const healed = healManifest(raw);
const themes: PluginThemeDef[] = raw.contributes.themes;

it("heals cleanly and is data only", () => {
  expect(healed.ok).toBe(true);
  const m = (healed as { manifest: PluginManifest }).manifest;
  expect(m).toMatchObject({ id: "theme-pack", manifestVersion: 1, version: "1.0.0", minAppVersion: "0.13.0", renderer: false, hasMainPart: false, apiVersion: null });
  expect(pluginKind(m)).toBe("data");
  expect(m.themes.map((t) => t.id)).toEqual(["solarized", "tokyo-night", "rose-pine", "everforest"]);
  expect(m.themes.map((t) => t.name)).toEqual(["Solarized", "Tokyo Night", "Rosé Pine", "Everforest"]);
  expect(m.themes.map((t) => t.variants)).toEqual(themes.map((t) => t.variants)); // nothing dropped
});

it("holds only manifest.json and README.md", () => expect(readdirSync("plugins/theme-pack").sort()).toEqual(["README.md", "manifest.json"]));

describe.each(themes.flatMap((t) => MODES.flatMap((m) => CONTRASTS.map((c) => [t.id, t, m, c.id] as const))))("%s %s %s", (_id, t, m, c) => {
  it("has the variant with lower-case hex", () => {
    const v = t.variants[m]![c]!;
    expect(Object.keys(v)).toHaveLength(13);
    expect(Object.values(v).every((x) => /^#[0-9a-f]{6}$/.test(x))).toBe(true);
  });
  it.each(checkPalette(t.variants[m]![c]!).map((r) => [`${r.rule.fg} on ${r.rule.bg}`, r] as const))("%s", (_n, r) => expect(r.ratio).toBeGreaterThanOrEqual(r.rule.min));
});

it("soft is below hard in every mode and no theme has a contrast warning", () => {
  for (const t of themes) {
    expect(contrastWarnings(t)).toBe(0);
    for (const m of MODES) expect(softBelowHard(t.variants[m]!.soft!, t.variants[m]!.hard!)).toBe(true);
  }
});

it("passes the plugin theme report", () => expect(pluginThemeReport(raw).failed).toBe(0));
