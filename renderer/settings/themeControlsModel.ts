import { resolveVariant, parseVariantKey, variantKey, type ResolvedMode, type ThemeEntry } from "../../shared/theme";
import type { ModeSetting, Settings } from "../../shared/settings";

/** The dark-mode switch: on is dark, off is light. */
export const modeFromSwitch = (dark: boolean): "light" | "dark" => (dark ? "dark" : "light");

/** Following the system sets "system"; turning it off keeps whichever mode is showing now, so nothing jumps. */
export function modeFromSystemToggle(on: boolean, systemDark: boolean): ModeSetting {
  return on ? "system" : systemDark ? "dark" : "light";
}

/** The settings a theme-and-contrast choice changes: the pair of the given mode. An invalid key changes nothing. */
export function patchForVariant(mode: ResolvedMode, key: string): Partial<Settings> {
  const v = parseVariantKey(key);
  if (!v) return {};
  return mode === "dark" ? { darkTheme: v.theme, darkContrast: v.contrast } : { lightTheme: v.theme, lightContrast: v.contrast };
}

/**
 * The variant key a mode's dropdown shows as selected: the contrast that exists for an available theme, else the
 * stored key as it is (it matches the "not installed" option).
 */
export function selectedVariant(
  s: Pick<Settings, "lightTheme" | "darkTheme" | "lightContrast" | "darkContrast">,
  mode: ResolvedMode,
  available: readonly ThemeEntry[],
): string {
  const [theme, contrast] = mode === "dark" ? [s.darkTheme, s.darkContrast] : [s.lightTheme, s.lightContrast];
  if (!available.some((e) => e.ref === theme && e.modes[mode])) return variantKey(theme, contrast);
  const r = resolveVariant({ mode, lightTheme: s.lightTheme, darkTheme: s.darkTheme, lightContrast: s.lightContrast, darkContrast: s.darkContrast }, mode === "dark", available);
  return variantKey(r.theme, r.contrast);
}
