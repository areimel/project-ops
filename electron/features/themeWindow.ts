import { nativeTheme } from "electron";
import type { Settings } from "../../shared/settings";
import { availableThemes, onPluginsChanged, pluginThemePalette, startupPalette } from "./plugins/plugins";
import { liveTheme, startupTheme, type WindowTheme } from "./themeWindowCore";

export { onPluginsChanged };

/** Before the plugin scan (window creation): the stored plugin theme comes from one bounded manifest read. */
export function windowThemeAtStart(s: Settings): WindowTheme {
  return startupTheme(s, nativeTheme.shouldUseDarkColors, startupPalette);
}

/** After the scan, and for every later repaint: the available themes decide. */
export function themeBackground(s: Settings): string {
  return liveTheme(s, nativeTheme.shouldUseDarkColors, availableThemes(), pluginThemePalette).bg;
}
