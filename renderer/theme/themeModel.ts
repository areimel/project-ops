import { BUILTIN_THEME_ENTRIES, resolveVariant, type Contrast, type ResolvedMode, type ThemeEntry, type ThemeRef, type VariantSettings } from "../../shared/theme";
import { themeCss, toThemeEntry, type PluginThemeView } from "../../shared/plugins/themes";

/** Built-in themes, then the plugin themes. */
export function themeEntries(plugins: readonly PluginThemeView[]): ThemeEntry[] {
  return [...BUILTIN_THEME_ENTRIES, ...plugins.map(toThemeEntry)];
}

/** The variant in force against built-in plus plugin themes, and the CSS rules the plugin themes need. */
export function pageTheme(
  s: VariantSettings,
  systemDark: boolean,
  plugins: readonly PluginThemeView[],
): { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast; css: string } {
  return { ...resolveVariant(s, systemDark, themeEntries(plugins)), css: themeCss(plugins) };
}
