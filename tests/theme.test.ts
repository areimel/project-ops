import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRASTS, THEMES, WINDOW_BG, isContrast, isThemeId, resolveMode, resolveVariant, themeVariants, variantKey, parseVariantKey, variantOptions, type Contrast, type ThemeId } from "../shared/theme";
import { contrastRatio } from "../renderer/theme/color";
import { ALL_TOKENS, BASE_TOKENS } from "../renderer/theme/tokenList";

const TOKENS = BASE_TOKENS;

type Palette = Record<(typeof TOKENS)[number], string>;

function parse(theme: ThemeId, mode: "light" | "dark", contrast: Contrast): Record<string, string> {
  const css = readFileSync(resolve(__dirname, `../renderer/theme/themes/${theme}.css`), "utf8");
  const sel = `\\[data-theme="${theme}"\\]\\[data-mode="${mode}"\\]\\[data-contrast="${contrast}"\\]`;   // `:root[...][...], [...][...] {`: root and any element
  const block = new RegExp(`:root${sel},\\s*${sel}\\s*\\{([^}]*)\\}`).exec(css);
  if (!block) throw new Error(`no ${theme} ${mode} ${contrast} block`);
  return Object.fromEntries([...block[1].matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

describe.each(themeVariants())("$theme $label", ({ theme, mode, contrast }) => {
  {
    const p = parse(theme, mode, contrast) as Palette;
    const ratio = (fg: keyof Palette, bg: keyof Palette) => contrastRatio(p[fg], p[bg]);

    it("defines every base token and nothing else", () => {
      expect(Object.keys(p).sort()).toEqual([...TOKENS].sort());
    });
    it("window background matches --bg", () => {
      expect(WINDOW_BG[theme][mode][contrast].toLowerCase()).toBe(p.bg.toLowerCase());
    });
    it.each(["surface", "surface-raised", "bg"] as const)("text and muted text pass AA on %s", (bg) => {
      expect(ratio("text", bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio("text-muted", bg)).toBeGreaterThanOrEqual(4.5);
    });
    it("ink passes AA on accent and danger", () => {
      expect(ratio("accent-ink", "accent")).toBeGreaterThanOrEqual(4.5);
      expect(ratio("danger-ink", "danger")).toBeGreaterThanOrEqual(4.5);
    });
    it.each(["surface", "surface-raised"] as const)("accent text, danger text and success pass AA on %s", (bg) => {
      for (const fg of ["accent-text", "danger-text", "success"] as const) expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
    it("danger text passes AA on bg", () => {
      expect(ratio("danger-text", "bg")).toBeGreaterThanOrEqual(4.5);
    });
    it("danger fill (buttons, bars, dots) is visible on surface and bg (3:1)", () => {
      expect(ratio("danger", "surface")).toBeGreaterThanOrEqual(3);
      expect(ratio("danger", "bg")).toBeGreaterThanOrEqual(3);
    });
    it("accent line (focus ring, selection bar) is visible on surface and bg (3:1)", () => {
      expect(ratio("accent-text", "surface")).toBeGreaterThanOrEqual(3);
      expect(ratio("accent-text", "bg")).toBeGreaterThanOrEqual(3);
    });
    it("control border (text-muted) is visible on surface and bg (3:1)", () => {
      expect(ratio("text-muted", "surface")).toBeGreaterThanOrEqual(3);
      expect(ratio("text-muted", "bg")).toBeGreaterThanOrEqual(3);
    });
  }
});

describe.each(THEMES.map((t) => t.id))("%s soft vs hard", (theme) => {
  it.each(["light", "dark"] as const)("%s soft has lower text contrast than hard", (mode) => {
    const [soft, hard] = (["soft", "hard"] as const).map((c) => parse(theme, mode, c));
    expect(contrastRatio(soft.text, soft.bg)).toBeLessThan(contrastRatio(hard.text, hard.bg));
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
    expect(isThemeId("kojima")).toBe(true);
    expect(isThemeId("kraft")).toBe(false);
    expect(isThemeId("neon")).toBe(false);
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
    const o = variantOptions();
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
});
