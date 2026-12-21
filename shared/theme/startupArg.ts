// What main writes into the window's argv and what the sandboxed preload reads back, so the first paint has the
// right theme. Pure, and only ever imports shared code (the preload is bundled alone).
import { DEFAULT_THEME, isBuiltinTheme, isContrast, isThemeRef, type Contrast, type ResolvedMode, type ThemeRef } from "../theme";
import type { AppBridge } from "../ipc/bridge";
import { BASE_TOKENS, type ThemePalette } from "./tokens";

export const THEME_ARG = "--app-theme=";
export const TOKENS_ARG = "--app-theme-tokens=";

const HEX = /^#[0-9a-f]{6}$/;

/** One argv entry, or two for a plugin theme (its 13 values in BASE_TOKENS order). */
export function themeArgs(t: { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast; palette: ThemePalette | null }): string[] {
  const args = [`${THEME_ARG}${t.theme}:${t.mode}:${t.contrast}`];
  if (t.palette && !isBuiltinTheme(t.theme)) args.push(`${TOKENS_ARG}${BASE_TOKENS.map((k) => t.palette![k]).join(",")}`);
  return args;
}

function parseTokens(raw: string): ThemePalette | null {
  const parts = raw.split(",");
  if (parts.length !== BASE_TOKENS.length || !parts.every((p) => HEX.test(p))) return null;
  return Object.fromEntries(BASE_TOKENS.map((k, i) => [k, parts[i]])) as ThemePalette;
}

/** Never throws: anything hostile, truncated or inconsistent gives the default theme and no tokens. */
export function initialThemeFromArgv(argv: readonly string[]): AppBridge["initialTheme"] {
  const fallback = (mode: ResolvedMode, contrast: Contrast): AppBridge["initialTheme"] => ({ theme: DEFAULT_THEME, mode, contrast, tokens: null });
  try {
    const arg = argv.find((a) => typeof a === "string" && a.startsWith(THEME_ARG))?.slice(THEME_ARG.length) ?? "";
    const [theme, m, c] = arg.split(":");
    const mode: ResolvedMode = m === "light" ? "light" : "dark";
    const contrast: Contrast = isContrast(c) ? c : "hard";
    if (!isThemeRef(theme)) return fallback(mode, contrast);
    if (isBuiltinTheme(theme)) return { theme, mode, contrast, tokens: null };
    const rawTokens = argv.find((a) => typeof a === "string" && a.startsWith(TOKENS_ARG))?.slice(TOKENS_ARG.length);
    const tokens = rawTokens === undefined ? null : parseTokens(rawTokens);
    return tokens ? { theme, mode, contrast, tokens } : fallback(mode, contrast);
  } catch {
    return fallback("dark", "hard");
  }
}
