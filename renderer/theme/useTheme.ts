import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import type { Contrast, ResolvedMode, ThemeEntry, ThemeRef } from "../../shared/theme";
import { usePluginThemes, usePluginThemesLoaded } from "../hooks/usePlugins";
import { pageTheme, themeEntries } from "./themeModel";
import { writeThemeStyle } from "./themeStyle";
import { useSettings, useSettingsLoaded } from "../hooks/useSettings";
import { ensureContrast, inkFor, isHex } from "../../shared/theme/color";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribe(cb: () => void): () => void {
  const q = window.matchMedia(DARK_QUERY);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
}
const systemDark = () => window.matchMedia(DARK_QUERY).matches;

/** True while the OS prefers dark; follows `nativeTheme` and updates live. */
export function useSystemDark(): boolean {
  return useSyncExternalStore(subscribe, systemDark, () => false);
}

const ACCENT_PROPS = ["--accent", "--accent-ink", "--accent-text"] as const;

/**
 * Sets `data-theme`, `data-mode` and `data-contrast` on `root` and applies (or clears) the accent override.
 * Also used before React mounts, with `window.app.initialTheme`.
 */
export function applyTheme(root: HTMLElement, theme: ThemeRef, mode: ResolvedMode, contrast: Contrast, accent: string | null = null): void {
  root.dataset.theme = theme;
  root.dataset.mode = mode;
  root.dataset.contrast = contrast;
  for (const p of ACCENT_PROPS) root.style.removeProperty(p);
  if (!accent || !isHex(accent)) return;
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-ink", inkFor(accent));
  // As text or a thin line the accent must still read on the sheet: nudge it toward the page ink.
  const cs = getComputedStyle(root);
  const [surface, text] = [cs.getPropertyValue("--surface").trim(), cs.getPropertyValue("--text").trim()];
  root.style.setProperty("--accent-text", isHex(surface) && isHex(text) ? ensureContrast(accent, surface, text) : accent);
}

/** Built-in themes plus the themes of enabled plugins. */
export function useThemeEntries(): readonly ThemeEntry[] {
  const plugins = usePluginThemes();
  return useMemo(() => themeEntries(plugins), [plugins]);
}

/** Call once in the shell. Keeps `<html>` in step with the saved theme, mode and accent. */
export function useTheme(): { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast } {
  const [settings] = useSettings();
  const settingsLoaded = useSettingsLoaded();
  const themesLoaded = usePluginThemesLoaded();
  const plugins = usePluginThemes();
  const dark = useSystemDark();
  const { theme, mode, contrast, css } = useMemo(() => pageTheme(settings, dark, plugins), [settings, dark, plugins]);
  const loaded = settingsLoaded && themesLoaded;
  // Until the saved settings and the plugin themes arrive, keep what main.tsx applied from main's initial theme,
  // so a saved light, soft or plugin choice does not flash the defaults first.
  useLayoutEffect(() => {
    if (!loaded) return;
    writeThemeStyle(css);   // first: applyTheme reads --surface and --text from the new rule
    applyTheme(document.documentElement, theme, mode, contrast, settings.accent);
  }, [loaded, css, theme, mode, contrast, settings.accent]);
  return { theme, mode, contrast };
}
