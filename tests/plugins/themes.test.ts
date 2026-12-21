import { describe, expect, it } from "vitest";
import { BASE_TOKENS, type ThemePalette } from "../../shared/theme/tokens";
import { parseThemeBlock } from "../../shared/theme/contrastRules";
import { contrastWarnings, healThemeDef, paletteFor, themeCss, themeRule, toThemeEntry, type PluginThemeView } from "../../shared/plugins";

const p = Object.fromEntries(BASE_TOKENS.map((t, i) => [t, `#${(i + 1).toString(16).padStart(2, "0")}aabb`])) as ThemePalette;
const raw = (over: object = {}) => ({ id: "x", name: "X", variants: { dark: { hard: p } }, ...over });
const view = (variants: PluginThemeView["variants"]): PluginThemeView => ({ ref: "theme-pack.x", pluginId: "theme-pack", name: "X", variants, warnings: 0 });

describe("healThemeDef", () => {
  it("a variant with a missing or bad token is dropped; a theme with none is null", () => {
    const { bg: _bg, ...noBg } = p;
    expect(healThemeDef(raw({ variants: { dark: { hard: noBg } } }))).toBeNull();
    expect(healThemeDef(raw({ variants: { dark: { hard: { ...p, bg: "red" }, soft: p } } }))?.variants).toEqual({ dark: { soft: p } });
    expect(healThemeDef(raw({ variants: { dark: { hard: { ...p, bg: "#fff" } } } }))).toBeNull();
    expect(healThemeDef(null)).toBeNull();
    expect(healThemeDef(raw({ id: "Bad Id" }))).toBeNull();
    expect(healThemeDef(raw({ name: "" }))).toBeNull();
  });
  it("values are stored lower case; keys beyond the 13 tokens are ignored", () => {
    const up = { ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.toUpperCase().replace("#", "#")])), extra: "#000000" };
    const d = healThemeDef(raw({ variants: { light: { soft: up } } }));
    expect(d?.variants.light?.soft).toEqual(p);
    expect(Object.keys(d!.variants.light!.soft!)).toHaveLength(13);
  });
});

describe("variants", () => {
  it("paletteFor falls back soft<->hard inside a mode, never across modes", () => {
    const v = view({ dark: { hard: p } });
    expect(paletteFor(v, "dark", "soft")).toBe(p);
    expect(paletteFor(v, "dark", "hard")).toBe(p);
    expect(paletteFor(v, "light", "hard")).toBeNull();
  });
  it("toThemeEntry lists only the contrasts that exist", () => {
    expect(toThemeEntry(view({ dark: { hard: p } })).modes).toEqual({ dark: ["hard"] });
    expect(toThemeEntry(view({ dark: { hard: p } }))).toMatchObject({ ref: "theme-pack.x", builtin: false });
  });
});

describe("css", () => {
  it("themeRule has the built-in selector shape", () => {
    expect(parseThemeBlock(themeRule("theme-pack.x", "dark", "soft", p), "theme-pack.x", "dark", "soft")).toEqual(p);
  });
  it("themeRule refuses a ref or value that is not validated", () => {
    expect(() => themeRule('x"]{}', "dark", "hard", p)).toThrow();
    expect(() => themeRule("a.b", "dark", "hard", { ...p, bg: "red;}" })).toThrow();
    expect(() => themeRule("a.b", "dark", "hard", { ...p, bg: "#ABCDEF" })).toThrow();
    expect(() => themeRule("a.b", "dark", "hard", { ...p, bg: "#abc" })).toThrow();
  });
  it("themeCss writes both contrasts of a mode that has one", () => {
    const css = themeCss([view({ dark: { hard: p } })]);
    expect(css.split("\n")).toHaveLength(2);
    expect(parseThemeBlock(css, "theme-pack.x", "dark", "soft")).toEqual(p);
    expect(parseThemeBlock(css, "theme-pack.x", "light", "soft")).toBeNull();
  });
  it("contrastWarnings counts failed CONTRAST_RULES over every variant", () => {
    const flat = Object.fromEntries(BASE_TOKENS.map((t) => [t, "#777777"])) as ThemePalette;
    const one = contrastWarnings({ id: "x", name: "X", variants: { dark: { hard: flat } } });
    expect(one).toBeGreaterThan(0);
    expect(contrastWarnings({ id: "x", name: "X", variants: { dark: { hard: flat }, light: { soft: flat } } })).toBe(one * 2);
  });
});
