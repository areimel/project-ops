export const THEMES = [{ id: "kojima", name: "Kojima" }] as const;
export type ThemeId = (typeof THEMES)[number]["id"];
export type ResolvedMode = "light" | "dark";
export const MODES = ["light", "dark"] as const;

/** Soft is a lower-contrast variant of a mode, hard the high-contrast one. Chosen per mode in the settings. */
export const CONTRASTS = [{ id: "soft", name: "Soft" }, { id: "hard", name: "Hard" }] as const;
export type Contrast = (typeof CONTRASTS)[number]["id"];
export const isContrast = (x: unknown): x is Contrast => CONTRASTS.some((c) => c.id === x);

/** --bg per theme, mode and contrast, for BrowserWindow backgroundColor. tests/theme.test.ts checks it against the CSS. */
export const WINDOW_BG: Record<ThemeId, Record<ResolvedMode, Record<Contrast, string>>> = {
  kojima: {
    light: { soft: "#E7E2D5", hard: "#F6F3EA" },
    dark: { soft: "#1D1C18", hard: "#0E0D0B" },
  },
};
export const isThemeId = (x: unknown): x is ThemeId => THEMES.some((t) => t.id === x);

/** "system" follows the OS preference; anything else is taken as is. */
export function resolveMode(mode: "system" | "light" | "dark", systemDark: boolean): ResolvedMode {
  return mode === "system" ? (systemDark ? "dark" : "light") : mode;
}

/** The mode in force and the contrast chosen for that mode. */
export function resolveVariant(
  s: { mode: "system" | "light" | "dark"; lightContrast: Contrast; darkContrast: Contrast },
  systemDark: boolean,
): { mode: ResolvedMode; contrast: Contrast } {
  const mode = resolveMode(s.mode, systemDark);
  return { mode, contrast: mode === "dark" ? s.darkContrast : s.lightContrast };
}

/** Every theme x mode x contrast, for the styleguide, tests and the settings. */
export function themeVariants(): { theme: ThemeId; themeName: string; mode: ResolvedMode; contrast: Contrast; label: string }[] {
  const out: ReturnType<typeof themeVariants> = [];
  for (const t of THEMES) for (const mode of MODES) for (const c of CONTRASTS) {
    out.push({ theme: t.id, themeName: t.name, mode, contrast: c.id, label: `${mode === "dark" ? "Dark" : "Light"} ${c.id}` });
  }
  return out;
}
