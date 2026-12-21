import { describe, expect, it } from "vitest";
import { initialThemeFromArgv, themeArgs } from "../../shared/theme/startupArg";
import { DEFAULT_THEME } from "../../shared/theme";
import { BASE_TOKENS, type ThemePalette } from "../../shared/theme/tokens";

const P = Object.fromEntries(BASE_TOKENS.map((t, i) => [t, `#${(i + 16).toString(16).padStart(2, "0")}aa00`])) as ThemePalette;
const REF = "theme-pack.solarized";
const DEF = { theme: DEFAULT_THEME, mode: "dark", contrast: "hard", tokens: null };
const toks = (n: number) => `--app-theme-tokens=${BASE_TOKENS.slice(0, n).map((t) => P[t]).join(",")}`;

describe("startup arguments", () => {
  it("writes one entry for a built-in", () => {
    expect(themeArgs({ theme: "nord", mode: "dark", contrast: "soft", palette: null })).toEqual(["--app-theme=nord:dark:soft"]);
  });
  it("writes two for a plugin theme", () => {
    const a = themeArgs({ theme: REF, mode: "light", contrast: "hard", palette: P });
    expect(a).toHaveLength(2);
    expect(a[1]).toBe(`--app-theme-tokens=${BASE_TOKENS.map((t) => P[t]).join(",")}`);
  });
  it("round-trips", () => {
    const x = { theme: REF, mode: "light", contrast: "soft", palette: P } as const;
    expect(initialThemeFromArgv(themeArgs(x))).toEqual({ theme: REF, mode: "light", contrast: "soft", tokens: P });
    expect(initialThemeFromArgv(themeArgs({ theme: "nord", mode: "dark", contrast: "soft", palette: null }))).toEqual({ theme: "nord", mode: "dark", contrast: "soft", tokens: null });
  });
  it("falls back on junk", () => {
    expect(initialThemeFromArgv([])).toEqual(DEF);
    expect(initialThemeFromArgv([`--app-theme=${REF}:dark:hard`])).toEqual(DEF);
    expect(initialThemeFromArgv([`--app-theme=${REF}:dark:hard`, toks(12)])).toEqual(DEF);
    expect(initialThemeFromArgv([`--app-theme=${REF}:dark:hard`, toks(13).replace("#10aa00", "#fff")])).toEqual(DEF);
    expect(initialThemeFromArgv([`--app-theme=${REF}:dark:hard`, toks(13).replace("#10aa00", "#10AA00")])).toEqual(DEF);
    expect(initialThemeFromArgv(["--app-theme=<x>:dark"])).toEqual(DEF);
  });
  it("ignores tokens on a built-in", () => {
    expect(initialThemeFromArgv(["--app-theme=nord:dark:hard", toks(13)]).tokens).toBeNull();
  });
});
