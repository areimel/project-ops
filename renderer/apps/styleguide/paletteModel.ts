import { CONTRASTS, MODES, themeVariants, type Contrast, type ResolvedMode, type ThemeRef } from "../../../shared/theme";
import type { PluginThemeView } from "../../../shared/plugins/themes";

export interface PaletteVariant { theme: ThemeRef; themeName: string; mode: ResolvedMode; contrast: Contrast }

/** Built-in themes in THEMES order, then plugin themes by name. A plugin theme lists only the variants it defines. */
export function paletteGroups(plugins: readonly PluginThemeView[]): { theme: ThemeRef; name: string; variants: PaletteVariant[] }[] {
  const builtin = themeVariants();
  const groups = [...new Set(builtin.map((v) => v.theme))].map((theme) => {
    const of = builtin.filter((v) => v.theme === theme);
    return { theme: theme as ThemeRef, name: of[0].themeName, variants: of.map(({ theme: t, themeName, mode, contrast }): PaletteVariant => ({ theme: t, themeName, mode, contrast })) };
  });
  const extra = [...plugins].sort((a, b) => a.name.localeCompare(b.name) || a.ref.localeCompare(b.ref)).map((t) => ({
    theme: t.ref,
    name: t.name,
    variants: MODES.flatMap((mode) => CONTRASTS.filter((c) => t.variants[mode]?.[c.id]).map((c): PaletteVariant => ({ theme: t.ref, themeName: t.name, mode, contrast: c.id }))),
  }));
  return [...groups, ...extra];
}
