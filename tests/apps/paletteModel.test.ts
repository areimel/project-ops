import { describe, expect, it } from "vitest";
import { paletteGroups } from "../../renderer/apps/styleguide/paletteModel";
import { BASE_TOKENS, type ThemePalette } from "../../shared/theme/tokens";
import type { PluginThemeView } from "../../shared/plugins/themes";

const p = Object.fromEntries(BASE_TOKENS.map((t) => [t, "#808080"])) as ThemePalette;
const view = (ref: string, name: string): PluginThemeView => ({ ref, pluginId: ref.split(".")[0], name, warnings: 0, variants: { dark: { hard: p } } });

describe("paletteGroups", () => {
  it("has five built-in groups of four with no plugin", () => {
    const g = paletteGroups([]);
    expect(g).toHaveLength(5);
    expect(g.every((x) => x.variants.length === 4)).toBe(true);
  });
  it("adds a plugin theme with only the variants it defines", () => {
    const g = paletteGroups([view("theme-pack.solarized", "Solarized")]);
    expect(g[5]).toEqual({ theme: "theme-pack.solarized", name: "Solarized", variants: [{ theme: "theme-pack.solarized", themeName: "Solarized", mode: "dark", contrast: "hard" }] });
  });
  it("sorts plugin themes by name", () => {
    const g = paletteGroups([view("a-pack.zed", "Zed"), view("b-pack.alpha", "Alpha")]);
    expect(g.slice(5).map((x) => x.name)).toEqual(["Alpha", "Zed"]);
  });
});
