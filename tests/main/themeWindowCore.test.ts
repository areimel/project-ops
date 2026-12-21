import { describe, expect, it, vi } from "vitest";
import { liveTheme, startupTheme } from "../../electron/features/themeWindowCore";
import { BUILTIN_THEME_ENTRIES, WINDOW_BG, type ThemeEntry } from "../../shared/theme";
import { BASE_TOKENS, type ThemePalette } from "../../shared/theme/tokens";

const P = Object.fromEntries(BASE_TOKENS.map((t) => [t, "#123456"])) as ThemePalette;
const ENTRY: ThemeEntry = { ref: "theme-pack.solarized", name: "Solarized", builtin: false, modes: { dark: ["soft", "hard"] } };
const s = { mode: "dark", lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "hard" } as const;

describe("window theme", () => {
  it("plugin gone at start: default theme, default colour, no tokens", () => {
    expect(startupTheme(s, true, () => null)).toEqual({ theme: "kojima", mode: "dark", contrast: "hard", palette: null, bg: WINDOW_BG.kojima.dark.hard });
  });
  it("plugin theme at start: its bg and values", () => {
    const t = startupTheme(s, true, (ref, m, c) => (ref === s.darkTheme && m === "dark" && c === "hard" ? P : null));
    expect(t).toEqual({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard", palette: P, bg: P.bg });
  });
  it("a built-in never reads a manifest", () => {
    const spy = vi.fn();
    startupTheme({ ...s, darkTheme: "nord" }, true, spy);
    expect(spy).not.toHaveBeenCalled();
  });
  it("after the scan: unavailable falls back, available returns", () => {
    expect(liveTheme(s, true, BUILTIN_THEME_ENTRIES, () => P).bg).toBe(WINDOW_BG.kojima.dark.hard);
    expect(liveTheme(s, true, [...BUILTIN_THEME_ENTRIES, ENTRY], () => P)).toMatchObject({ theme: s.darkTheme, bg: P.bg });
  });
  it("an available theme whose palette cannot be read falls back too", () => {
    expect(liveTheme(s, true, [...BUILTIN_THEME_ENTRIES, ENTRY], () => null).theme).toBe("kojima");
  });
});
