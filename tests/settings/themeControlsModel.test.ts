import { BUILTIN_THEME_ENTRIES, variantOptions, type ThemeEntry } from "../../shared/theme";
import { themeEntries } from "../../renderer/theme/themeModel";
import { BASE_TOKENS, type ThemePalette } from "../../shared/theme/tokens";
import type { PluginThemeView } from "../../shared/plugins/themes";
import { describe, expect, it } from "vitest";
import { modeFromSwitch, modeFromSystemToggle, patchForVariant, selectedVariant } from "../../renderer/settings/themeControlsModel";

describe("themeControlsModel", () => {
  it("maps the dark switch to a mode", () => {
    expect(modeFromSwitch(true)).toBe("dark");
    expect(modeFromSwitch(false)).toBe("light");
  });
  it("turning follow-system off keeps the mode showing", () => {
    expect(modeFromSystemToggle(true, true)).toBe("system");
    expect(modeFromSystemToggle(false, true)).toBe("dark");
    expect(modeFromSystemToggle(false, false)).toBe("light");
  });
  it("patches the pair of the given mode", () => {
    expect(patchForVariant("light", "kojima:soft")).toEqual({ lightTheme: "kojima", lightContrast: "soft" });
    expect(patchForVariant("dark", "kojima:hard")).toEqual({ darkTheme: "kojima", darkContrast: "hard" });
  });
  it("ignores an invalid key", () => {
    expect(patchForVariant("dark", "nope:soft")).toEqual({});
    expect(patchForVariant("light", "kojima")).toEqual({});
  });
  it("reads the selected variant per mode", () => {
    const s = { lightTheme: "kojima", darkTheme: "kojima", lightContrast: "soft", darkContrast: "hard" } as const;
    expect(selectedVariant(s, "light", BUILTIN_THEME_ENTRIES)).toBe("kojima:soft");
    expect(selectedVariant(s, "dark", BUILTIN_THEME_ENTRIES)).toBe("kojima:hard");
  });
  it("handles plugin themes", () => {
    const PACK: ThemeEntry = { ref: "theme-pack.solarized", name: "Solarized", builtin: false, modes: { light: ["soft", "hard"], dark: ["hard"] } };
    const s = { lightTheme: "kojima", darkTheme: PACK.ref, lightContrast: "soft", darkContrast: "soft" } as const;
    expect(selectedVariant(s, "dark", [...BUILTIN_THEME_ENTRIES, PACK])).toBe("theme-pack.solarized:hard");
    expect(selectedVariant(s, "dark", BUILTIN_THEME_ENTRIES)).toBe("theme-pack.solarized:soft");
    expect(patchForVariant("dark", "theme-pack.solarized:hard")).toEqual({ darkTheme: "theme-pack.solarized", darkContrast: "hard" });
  });
  it("shows a stored plugin theme as not installed, then installed", () => {
    const p = Object.fromEntries(BASE_TOKENS.map((t) => [t, "#808080"])) as ThemePalette;
    const VIEW: PluginThemeView = { ref: "theme-pack.solarized", pluginId: "theme-pack", name: "Solarized", warnings: 0, variants: { dark: { soft: p, hard: p } } };
    const s = { lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "soft" } as const;
    const none = themeEntries([]);
    const gone = variantOptions("dark", none, selectedVariant(s, "dark", none));
    expect(gone[gone.length - 1]).toEqual({ value: "theme-pack.solarized:soft", label: "Solarized (not installed)" });
    const back = themeEntries([VIEW]);
    const opts = variantOptions("dark", back, selectedVariant(s, "dark", back));
    expect(opts).toContainEqual({ value: "theme-pack.solarized:soft", label: "Solarized Soft" });
    expect(opts.some((o) => o.label.includes("not installed"))).toBe(false);
  });
});
