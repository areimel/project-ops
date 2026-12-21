import { brand } from "./brand";
import type { ThemePalette } from "./theme/tokens";

export const THEMES = [{ id: "kojima", name: "Kojima" }, { id: "gruvbox", name: "Gruvbox" }, { id: "nord", name: "Nord" }, { id: "monokai", name: "Monokai" }, { id: "catppuccin", name: "Catppuccin" }] as const;
export type BuiltinThemeId = (typeof THEMES)[number]["id"];
/** A built-in id ("kojima") or a plugin theme reference ("theme-pack.solarized"). */
export type ThemeRef = string;
export type ResolvedMode = "light" | "dark";
export const MODES = ["light", "dark"] as const;

/** Soft is a lower-contrast variant of a mode, hard the high-contrast one. Chosen per mode in the settings. */
export const CONTRASTS = [{ id: "soft", name: "Soft" }, { id: "hard", name: "Hard" }] as const;
export type Contrast = (typeof CONTRASTS)[number]["id"];
export const isContrast = (x: unknown): x is Contrast => CONTRASTS.some((c) => c.id === x);

/** --bg per theme, mode and contrast, for BrowserWindow backgroundColor. tests/theme.test.ts checks it against the CSS. */
export const WINDOW_BG: Record<BuiltinThemeId, Record<ResolvedMode, Record<Contrast, string>>> = {
  kojima: {
    light: { soft: "#E7E2D5", hard: "#F6F3EA" },
    dark: { soft: "#1D1C18", hard: "#0E0D0B" },
  },
  gruvbox: {
    light: { soft: "#F2E5BC", hard: "#F9F5D7" },
    dark: { soft: "#282828", hard: "#1D2021" },
  },
  nord: {
    light: { soft: "#E5E9F0", hard: "#ECEFF4" },
    dark: { soft: "#2E3440", hard: "#242933" },
  },
  monokai: {
    light: { soft: "#ECEBE0", hard: "#FAFAF5" },
    dark: { soft: "#272822", hard: "#1E1F1C" },
  },
  catppuccin: {
    light: { soft: "#E6E9EF", hard: "#EFF1F5" },
    dark: { soft: "#1E2030", hard: "#11111B" },
  },
};
export const isBuiltinTheme = (x: unknown): x is BuiltinThemeId => THEMES.some((t) => t.id === x);

/** The reference of a plugin theme: `<plugin id>.<theme id>`. A bare word is only ever a built-in id. */
export const THEME_REF = /^[a-z][a-z0-9-]{1,31}\.[a-z][a-z0-9-]{0,31}$/;
export const isThemeRef = (x: unknown): x is ThemeRef => isBuiltinTheme(x) || (typeof x === "string" && THEME_REF.test(x));

export const DEFAULT_THEME: BuiltinThemeId = isBuiltinTheme(brand.defaultTheme) ? brand.defaultTheme : "kojima";

/** One theme the page or main can offer: which modes and contrasts really exist for it. */
export interface ThemeEntry { ref: ThemeRef; name: string; builtin: boolean; modes: Partial<Record<ResolvedMode, readonly Contrast[]>> }

export const BUILTIN_THEME_ENTRIES: readonly ThemeEntry[] = THEMES.map((t) => ({
  ref: t.id, name: t.name, builtin: true,
  modes: { light: CONTRASTS.map((c) => c.id), dark: CONTRASTS.map((c) => c.id) },
}));

export interface VariantSettings { mode: "system" | "light" | "dark"; lightTheme: ThemeRef; darkTheme: ThemeRef; lightContrast: Contrast; darkContrast: Contrast }

/** "system" follows the OS preference; anything else is taken as is. */
export function resolveMode(mode: "system" | "light" | "dark", systemDark: boolean): ResolvedMode {
  return mode === "system" ? (systemDark ? "dark" : "light") : mode;
}

/**
 * The mode in force, with the theme and contrast chosen for that mode. A theme that is not available (or lacks
 * the mode) gives the default theme; a contrast the theme lacks gives the first one it has. Nothing is stored.
 */
export function resolveVariant(
  s: VariantSettings,
  systemDark: boolean,
  available: readonly ThemeEntry[] = BUILTIN_THEME_ENTRIES,
): { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast } {
  const mode = resolveMode(s.mode, systemDark);
  const [stored, contrast] = mode === "dark" ? [s.darkTheme, s.darkContrast] : [s.lightTheme, s.lightContrast];
  const has = available.find((e) => e.ref === stored)?.modes[mode];
  if (!has || has.length === 0) return { theme: DEFAULT_THEME, mode, contrast };
  return { theme: stored, mode, contrast: has.includes(contrast) ? contrast : has[0] };
}

/** The window colour of a resolved variant: a built-in from WINDOW_BG, a plugin theme from its palette, else the default's. */
export function windowBackground(v: { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast }, palette: ThemePalette | null): string {
  if (isBuiltinTheme(v.theme)) return WINDOW_BG[v.theme][v.mode][v.contrast];
  return palette ? palette.bg : WINDOW_BG[DEFAULT_THEME][v.mode][v.contrast];
}

/** A theme and contrast as one string ("kojima:soft"), the value of the settings' style dropdowns. */
export const variantKey = (theme: ThemeRef, contrast: Contrast): string => `${theme}:${contrast}`;

export function parseVariantKey(key: unknown): { theme: ThemeRef; contrast: Contrast } | null {
  if (typeof key !== "string") return null;
  const [theme, contrast, ...rest] = key.split(":");
  return rest.length === 0 && isThemeRef(theme) && isContrast(contrast) ? { theme, contrast } : null;
}

const notInstalledName = (ref: ThemeRef): string => {
  const local = (ref.split(".")[1] ?? ref).replace(/-/g, " ");
  return local.charAt(0).toUpperCase() + local.slice(1);
};

/**
 * Dropdown options for one mode: built-ins in THEMES order, then plugin themes by name, one option per contrast
 * the theme has for that mode. A stored choice whose theme is not offered is appended as "(not installed)".
 */
export function variantOptions(mode: ResolvedMode, available: readonly ThemeEntry[], stored?: string): { value: string; label: string }[] {
  const has = available.filter((e) => (e.modes[mode]?.length ?? 0) > 0);
  const builtins = THEMES.flatMap((t) => has.filter((e) => e.builtin && e.ref === t.id));
  const plugins = has.filter((e) => !e.builtin).sort((a, b) => a.name.localeCompare(b.name) || a.ref.localeCompare(b.ref));
  const out = [...builtins, ...plugins].flatMap((e) =>
    CONTRASTS.filter((c) => e.modes[mode]?.includes(c.id)).map((c) => ({ value: variantKey(e.ref, c.id), label: `${e.name} ${c.name}` })));
  const v = parseVariantKey(stored);
  if (v && !available.some((e) => e.ref === v.theme)) out.push({ value: stored as string, label: `${notInstalledName(v.theme)} (not installed)` });
  return out;
}

/** Every built-in theme x mode x contrast, for the styleguide, tests and the contrast report. */
export function themeVariants(): { theme: BuiltinThemeId; themeName: string; mode: ResolvedMode; contrast: Contrast; label: string }[] {
  const out: ReturnType<typeof themeVariants> = [];
  for (const t of THEMES) for (const mode of MODES) for (const c of CONTRASTS) {
    out.push({ theme: t.id, themeName: t.name, mode, contrast: c.id, label: `${mode === "dark" ? "Dark" : "Light"} ${c.id}` });
  }
  return out;
}
