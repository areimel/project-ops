// The window colour and first-paint palette for the saved theme (pure; themeWindow.ts reads the plugins).
import {
  BUILTIN_THEME_ENTRIES, DEFAULT_THEME, isBuiltinTheme, resolveMode, resolveVariant, windowBackground,
  type Contrast, type ResolvedMode, type ThemeEntry, type ThemeRef, type VariantSettings,
} from "../../shared/theme";
import type { ThemePalette } from "../../shared/theme/tokens";

export interface WindowTheme { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast; palette: ThemePalette | null; bg: string }
type ReadPalette = (ref: ThemeRef, mode: ResolvedMode, contrast: Contrast) => ThemePalette | null;

const build = (v: { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast }, palette: ThemePalette | null): WindowTheme => {
  const p = isBuiltinTheme(v.theme) ? null : palette;
  return { ...v, palette: p, bg: windowBackground(v, p) };
};

/** Before the first scan: the stored plugin theme is read from its own manifest; a built-in never reads one. */
export function startupTheme(s: VariantSettings, systemDark: boolean, readPalette: ReadPalette): WindowTheme {
  const mode = resolveMode(s.mode, systemDark);
  const [stored, contrast] = mode === "dark" ? [s.darkTheme, s.darkContrast] : [s.lightTheme, s.lightContrast];
  if (isBuiltinTheme(stored)) return build(resolveVariant(s, systemDark), null);
  const palette = readPalette(stored, mode, contrast);
  if (!palette) return build({ theme: DEFAULT_THEME, mode, contrast }, null);
  const entry: ThemeEntry = { ref: stored, name: stored, builtin: false, modes: { [mode]: [contrast] } };
  return build(resolveVariant(s, systemDark, [...BUILTIN_THEME_ENTRIES, entry]), palette);
}

/** After the scan: the available list decides, and a theme whose palette cannot be read falls back too. */
export function liveTheme(s: VariantSettings, systemDark: boolean, available: readonly ThemeEntry[], palette: ReadPalette): WindowTheme {
  const v = resolveVariant(s, systemDark, available);
  if (isBuiltinTheme(v.theme)) return build(v, null);
  const p = palette(v.theme, v.mode, v.contrast);
  return p ? build(v, p) : build({ theme: DEFAULT_THEME, mode: v.mode, contrast: v.contrast }, null);
}
