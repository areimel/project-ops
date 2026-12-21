import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BUILTIN_THEME_ENTRIES, CONTRASTS, DEFAULT_THEME, THEMES, WINDOW_BG, isBuiltinTheme, isContrast, isThemeRef, resolveMode, resolveVariant, themeVariants, variantKey, parseVariantKey, variantOptions, windowBackground, type BuiltinThemeId, type Contrast, type ThemeEntry } from "../shared/theme";
import { contrastRatio } from "../shared/theme/color";
import { ALL_TOKENS } from "../shared/theme/tokens";
import { checkPalette, missingOrExtraTokens, parseThemeBlock, softBelowHard, type Palette } from "../shared/theme/contrastRules";

function parse(theme: BuiltinThemeId, mode: "light" | "dark", contrast: Contrast): Palette {
  const css = readFileSync(resolve(__dirname, `../renderer/theme/themes/${theme}.css`), "utf8");
  const p = parseThemeBlock(css, theme, mode, contrast);
  if (!p) throw new Error(`no ${theme} ${mode} ${contrast} block`);
  return p as Palette;
}

describe.each(themeVariants())("$theme $label", ({ theme, mode, contrast }) => {
  const p = parse(theme, mode, contrast);

  it("defines every base token and nothing else", () => {
    expect(missingOrExtraTokens(p)).toEqual({ missing: [], extra: [] });
  });
  it("window background matches --bg", () => {
    expect(WINDOW_BG[theme][mode][contrast].toLowerCase()).toBe(p.bg.toLowerCase());
  });
  it.each(checkPalette(p).map((r) => [`${r.rule.fg} on ${r.rule.bg} >= ${r.rule.min} (${r.rule.why})`, r] as const))("%s", (_name, r) => {
    expect(r.ratio).toBeGreaterThanOrEqual(r.rule.min);
  });
});

describe("checkPalette", () => {
  const good = parse("kojima", "dark", "hard");
  it("passes a real palette", () => {
    expect(checkPalette(good).every((r) => r.ok && r.suggest === undefined)).toBe(true);
  });
  it("flags a failing pair and suggests a colour that passes", () => {
    const bad = { ...good, "surface-raised": "#45403d", text: "#5a5550" };
    const failed = checkPalette(bad).filter((r) => !r.ok);
    expect(failed.length).toBeGreaterThan(0);
    for (const r of failed) {
      expect(r.ratio).toBeLessThan(r.rule.min);
      expect(r.suggest).toBeDefined();
      expect(contrastRatio(r.suggest!, bad[r.rule.bg])).toBeGreaterThanOrEqual(r.rule.min);
    }
  });
});

describe.each(THEMES.map((t) => t.id))("%s soft vs hard", (theme) => {
  it.each(["light", "dark"] as const)("%s soft has lower text contrast than hard", (mode) => {
    expect(softBelowHard(parse(theme, mode, "soft"), parse(theme, mode, "hard"))).toBe(true);
  });
});

describe("token list", () => {
  const declared = (file: string): string[] => {
    const css = readFileSync(resolve(__dirname, `../renderer/theme/${file}`), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    return [...css.matchAll(/(?:^|[{;\s])--([a-z0-9-]+)\s*:/g)].map((m) => m[1]);
  };
  it("matches the custom properties declared in tokens.css and the theme files", () => {
    const found = new Set([...declared("tokens.css"), ...THEMES.flatMap((t) => declared(`themes/${t.id}.css`))]);
    expect([...found].sort()).toEqual([...new Set(ALL_TOKENS)].sort());
  });
  it("lists no token twice", () => {
    expect(new Set(ALL_TOKENS).size).toBe(ALL_TOKENS.length);
  });
});

describe("theme helpers", () => {
  it("knows the theme ids", () => {
    expect(isBuiltinTheme("kojima")).toBe(true);
    expect(isBuiltinTheme("kraft")).toBe(false);
    expect(isBuiltinTheme("neon")).toBe(false);
  });
  it("resolves the mode", () => {
    expect(resolveMode("system", true)).toBe("dark");
    expect(resolveMode("system", false)).toBe("light");
    expect(resolveMode("light", true)).toBe("light");
  });
  it("knows the contrasts", () => {
    expect(CONTRASTS.map((c) => c.id)).toEqual(["soft", "hard"]);
    expect(isContrast("soft")).toBe(true);
    expect(isContrast("medium")).toBe(false);
  });
  it("resolves the variant from the mode and the contrast of that mode", () => {
    const s = { mode: "system", lightTheme: "kojima", darkTheme: "kojima", lightContrast: "soft", darkContrast: "hard" } as const;
    expect(resolveVariant(s, true)).toEqual({ theme: "kojima", mode: "dark", contrast: "hard" });
    expect(resolveVariant(s, false)).toEqual({ theme: "kojima", mode: "light", contrast: "soft" });
    expect(resolveVariant({ ...s, mode: "light" }, true)).toEqual({ theme: "kojima", mode: "light", contrast: "soft" });
  });
  it("picks the theme of the mode in force", () => {
    const t = THEMES[THEMES.length - 1].id;
    const s = { mode: "dark", lightTheme: THEMES[0].id, darkTheme: t, lightContrast: "soft", darkContrast: "hard" } as const;
    expect(resolveVariant(s, false).theme).toBe(t);
    expect(resolveVariant({ ...s, mode: "light" }, true).theme).toBe(THEMES[0].id);
  });
  it("round-trips variant keys and rejects junk", () => {
    expect(variantKey("kojima", "soft")).toBe("kojima:soft");
    for (const t of THEMES) for (const c of CONTRASTS) expect(parseVariantKey(variantKey(t.id, c.id))).toEqual({ theme: t.id, contrast: c.id });
    for (const junk of ["", "kojima", "kojima:medium", "nope:soft", "kojima:soft:x", 4, null, undefined]) expect(parseVariantKey(junk)).toBeNull();
  });
  it("lists a dropdown option per theme and contrast", () => {
    const o = variantOptions("dark", BUILTIN_THEME_ENTRIES);
    expect(o).toHaveLength(THEMES.length * CONTRASTS.length);
    expect(o).toContainEqual({ value: "kojima:soft", label: "Kojima Soft" });
    expect(o).toContainEqual({ value: "kojima:hard", label: "Kojima Hard" });
  });
  it("lists every theme, mode and contrast", () => {
    const v = themeVariants();
    expect(v).toHaveLength(THEMES.length * 2 * CONTRASTS.length);
    expect(v.map((x) => x.label)).toContain("Dark hard");
    expect(v.map((x) => x.label)).toContain("Light soft");
  });
  const PACK: ThemeEntry = { ref: "theme-pack.solarized", name: "Solarized", builtin: false, modes: { light: ["soft", "hard"], dark: ["hard"] } };
  const sp = { mode: "dark", lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "soft" } as const;
  it("theme refs", () => {
    for (const ok of ["kojima", "theme-pack.solarized", "ab.c", "my-pack.tokyo-night"]) expect(isThemeRef(ok)).toBe(true);
    for (const bad of ["x", "nope", "a.b", "theme-pack.", ".solarized", "Theme-pack.x", "a.b.c", "x".repeat(33) + ".a", 4, null]) expect(isThemeRef(bad)).toBe(false);
  });
  it("an unavailable theme resolves to the default; the stored choice is not touched", () => {
    const frozen = Object.freeze({ ...sp });
    expect(resolveVariant(frozen, true)).toEqual({ theme: DEFAULT_THEME, mode: "dark", contrast: "soft" });
    expect(resolveVariant(frozen, true, BUILTIN_THEME_ENTRIES)).toEqual({ theme: "kojima", mode: "dark", contrast: "soft" });
    expect(frozen.darkTheme).toBe("theme-pack.solarized");
  });
  it("an available theme resolves to itself, and a missing contrast to the one that exists", () => {
    expect(resolveVariant(sp, true, [...BUILTIN_THEME_ENTRIES, PACK])).toEqual({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard" });
    expect(resolveVariant({ ...sp, mode: "light", lightTheme: "theme-pack.solarized" }, true, [...BUILTIN_THEME_ENTRIES, PACK]).theme).toBe("theme-pack.solarized");
  });
  it("a theme without the mode in force resolves to the default", () => {
    const darkOnly = { ...PACK, modes: { dark: ["hard"] as const } };
    expect(resolveVariant({ ...sp, mode: "light", lightTheme: PACK.ref }, false, [...BUILTIN_THEME_ENTRIES, darkOnly]).theme).toBe("kojima");
  });
  it("per-mode options: built-ins first, plugins by name, the not-installed entry last", () => {
    const z = { ...PACK, ref: "zz.alpha", name: "Alpha" };
    const dark = variantOptions("dark", [...BUILTIN_THEME_ENTRIES, PACK, z], "gone.tokyo-night:soft");
    expect(dark.slice(0, 10).map((o) => o.value)).toEqual(THEMES.flatMap((t) => [`${t.id}:soft`, `${t.id}:hard`]));
    expect(dark.slice(10)).toEqual([
      { value: "zz.alpha:hard", label: "Alpha Hard" },
      { value: "theme-pack.solarized:hard", label: "Solarized Hard" },
      { value: "gone.tokyo-night:soft", label: "Tokyo night (not installed)" },
    ]);
    expect(variantOptions("light", BUILTIN_THEME_ENTRIES, "kojima:soft")).toHaveLength(10);
  });
  it("window background: built-in from WINDOW_BG, plugin from its bg", () => {
    const palette = parse("kojima", "dark", "hard");
    expect(windowBackground({ theme: "nord", mode: "dark", contrast: "soft" }, null)).toBe(WINDOW_BG.nord.dark.soft);
    expect(windowBackground({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard" }, { ...palette, bg: "#002b36" })).toBe("#002b36");
    expect(windowBackground({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard" }, null)).toBe(WINDOW_BG[DEFAULT_THEME].dark.hard);
  });
});
