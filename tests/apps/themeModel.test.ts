import { describe, expect, it } from "vitest";
import { pageTheme, themeEntries } from "../../renderer/theme/themeModel";
import { THEMES } from "../../shared/theme";
import { BASE_TOKENS, type ThemePalette } from "../../shared/theme/tokens";
import { themeCss, type PluginThemeView } from "../../shared/plugins/themes";

const pal = (bg: string): ThemePalette => Object.fromEntries(BASE_TOKENS.map((t) => [t, t === "bg" ? bg : "#808080"])) as ThemePalette;
const VIEW: PluginThemeView = {
  ref: "theme-pack.solarized", pluginId: "theme-pack", name: "Solarized", warnings: 0,
  variants: { light: { soft: pal("#fdf6e3"), hard: pal("#ffffff") }, dark: { soft: pal("#002b36"), hard: pal("#001f27") } },
};
const s = { mode: "dark", lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "soft" } as const;

describe("pageTheme", () => {
  it("falls back to the default theme with no plugin", () => {
    expect(pageTheme(s, true, [])).toEqual({ theme: "kojima", mode: "dark", contrast: "soft", css: "" });
  });
  it("uses the plugin theme and writes its rules", () => {
    expect(pageTheme(s, true, [VIEW])).toMatchObject({ theme: "theme-pack.solarized", contrast: "soft" });
    expect(pageTheme(s, true, [VIEW]).css).toBe(themeCss([VIEW]));
    expect(pageTheme(s, true, [VIEW]).css).toContain('[data-theme="theme-pack.solarized"][data-mode="dark"][data-contrast="soft"]');
  });
  it("lists built-ins then plugins", () => {
    expect(themeEntries([VIEW]).map((e) => e.ref)).toEqual([...THEMES.map((t) => t.id), "theme-pack.solarized"]);
  });
});
