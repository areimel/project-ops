// A plugin's theme contribution: heal the definition, build the CSS rules the page inserts.
// Only validated ids and `#rrggbb` values may ever enter rule text (the page puts it in a <style> element).
import { BASE_TOKENS, type ThemePalette } from "../theme/tokens";
import { checkPalette } from "../theme/contrastRules";
import { CONTRASTS, MODES, type Contrast, type ResolvedMode } from "../theme";
import type { ThemeEntry, ThemeRef } from "../theme";
import { isObject, line } from "../collections/heal";
import { PLUGIN_LIMITS, THEME_LOCAL_ID } from "./limits";

export interface PluginThemeDef {
  id: string;
  name: string;
  variants: Partial<Record<ResolvedMode, Partial<Record<Contrast, ThemePalette>>>>;
}

export interface PluginThemeView {
  ref: ThemeRef;
  pluginId: string;
  name: string;
  variants: PluginThemeDef["variants"];
  warnings: number;
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;
const RULE_HEX = /^#[0-9a-f]{6}$/;
const RULE_REF = /^[a-z][a-z0-9-]{0,31}(\.[a-z][a-z0-9-]{0,31})?$/;

function healPalette(raw: unknown): ThemePalette | null {
  if (!isObject(raw)) return null;
  const out: Record<string, string> = {};
  for (const t of BASE_TOKENS) {
    const v = raw[t];
    if (typeof v !== "string" || !HEX6.test(v)) return null;
    out[t] = v.toLowerCase();
  }
  return out as ThemePalette;
}

/** A theme definition with only its valid variants, or null when it has none or no valid id and name. */
export function healThemeDef(raw: unknown): PluginThemeDef | null {
  try {
    if (!isObject(raw)) return null;
    const id = raw.id;
    if (typeof id !== "string" || !THEME_LOCAL_ID.test(id)) return null;
    const name = line(raw.name, PLUGIN_LIMITS.name);
    if (name === "") return null;
    const rawVariants = isObject(raw.variants) ? raw.variants : {};
    const variants: PluginThemeDef["variants"] = {};
    let count = 0;
    for (const mode of MODES) {
      const m = rawVariants[mode];
      if (!isObject(m)) continue;
      for (const { id: contrast } of CONTRASTS) {
        const p = healPalette(m[contrast]);
        if (!p) continue;
        (variants[mode] ??= {})[contrast] = p;
        count++;
      }
    }
    return count === 0 ? null : { id, name, variants };
  } catch {
    return null;
  }
}

export const themeRef = (pluginId: string, themeId: string): ThemeRef => `${pluginId}.${themeId}`;

export function toThemeEntry(t: PluginThemeView): ThemeEntry {
  const modes: ThemeEntry["modes"] = {};
  for (const mode of MODES) {
    const have = CONTRASTS.map((c) => c.id).filter((c) => t.variants[mode]?.[c]);
    if (have.length > 0) modes[mode] = have;
  }
  return { ref: t.ref, name: t.name, builtin: false, modes };
}

/** The palette of a variant; soft and hard stand in for each other inside a mode, never across modes. */
export function paletteFor(t: Pick<PluginThemeView, "variants">, mode: ResolvedMode, contrast: Contrast): ThemePalette | null {
  const m = t.variants[mode];
  if (!m) return null;
  return m[contrast] ?? m[contrast === "soft" ? "hard" : "soft"] ?? null;
}

/** Failed contrast rules over every variant. */
export function contrastWarnings(def: PluginThemeDef): number {
  let n = 0;
  for (const mode of MODES) {
    for (const { id } of CONTRASTS) {
      const p = def.variants[mode]?.[id];
      if (p) n += checkPalette(p).filter((r) => !r.ok).length;
    }
  }
  return n;
}

/** One rule in the built-in selector shape. Throws on a ref or value that is not validated. */
export function themeRule(ref: ThemeRef, mode: ResolvedMode, contrast: Contrast, p: ThemePalette): string {
  if (!RULE_REF.test(ref)) throw new Error("Invalid theme reference.");
  if (!(MODES as readonly string[]).includes(mode) || !CONTRASTS.some((c) => c.id === contrast)) throw new Error("Invalid theme variant.");
  const decls = BASE_TOKENS.map((t) => {
    const v = p[t];
    if (typeof v !== "string" || !RULE_HEX.test(v)) throw new Error(`Invalid colour for ${t}.`);
    return `--${t}: ${v};`;
  }).join(" ");
  const sel = `[data-theme="${ref}"][data-mode="${mode}"][data-contrast="${contrast}"]`;
  return `:root${sel}, ${sel} { ${decls} }`;
}

/** Every variant of every theme, with the soft/hard fallback written out, for the page's <style>. */
export function themeCss(themes: readonly PluginThemeView[]): string {
  const rules: string[] = [];
  for (const t of themes) {
    for (const mode of MODES) {
      if (!t.variants[mode]) continue;
      for (const { id } of CONTRASTS) {
        const p = paletteFor(t, mode, id);
        if (p) rules.push(themeRule(t.ref, mode, id, p));
      }
    }
  }
  return rules.join("\n");
}
