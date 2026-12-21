import { describe, expect, it } from "vitest";
import { defaultSettings, healSettings, healSettingsPatch } from "../../shared/settings";

describe("theme references in settings", () => {
  it("accepts well-formed plugin references", () => {
    expect(healSettingsPatch({ lightTheme: "theme-pack.solarized", darkTheme: "theme-pack.rose-pine" })).toEqual({ lightTheme: "theme-pack.solarized", darkTheme: "theme-pack.rose-pine" });
  });
  it("drops malformed ones", () => {
    expect(healSettingsPatch({ lightTheme: "theme-pack.", darkTheme: "Theme.X" })).toEqual({});
  });
  it("the legacy theme key only ever held built-ins", () => {
    expect(healSettingsPatch({ theme: "theme-pack.solarized" })).toEqual({});
  });
  it("keeps an unavailable theme stored", () => {
    expect(healSettings({ ...defaultSettings(), darkTheme: "gone.theme" }).darkTheme).toBe("gone.theme");
  });
});
