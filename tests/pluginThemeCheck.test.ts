import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPalette } from "../shared/theme/contrastRules";
import { formatResults, pluginThemeReport } from "../scripts/lib/pluginThemeCheck";

const good = {
  bg: "#101418", surface: "#161b21", "surface-raised": "#1d242c", text: "#e8edf2", "text-muted": "#a9b4c0",
  line: "#3a4452", accent: "#7fb8ff", "accent-text": "#7fb8ff", "accent-ink": "#101418",
  danger: "#ff8a8a", "danger-ink": "#101418", "danger-text": "#ffa0a0", success: "#8fd9a0",
};
const soft = { ...good, text: "#cfd6de" };
const manifest = (themes: unknown[]) => ({
  manifestVersion: 1, id: "demo-pack", name: "Demo", version: "1.0.0", minAppVersion: "0.13.0",
  contributes: { themes },
});
const theme = (variants: unknown) => ({ id: "demo", name: "Demo", variants });

describe("formatResults", () => {
  it("prints one line per rule with ok or FAIL and a suggestion", () => {
    const lines = formatResults(checkPalette({ ...good, text: good.bg }));
    expect(lines.length).toBe(checkPalette(good).length);
    expect(lines.some((l) => /text \/ bg\s+1\.0\s+>= 4\.5\s+FAIL\s+try #/.test(l))).toBe(true);
    expect(formatResults(checkPalette(good)).every((l) => l.endsWith("ok"))).toBe(true);
  });
});

describe("pluginThemeReport", () => {
  it("fails with the reason for a manifest that does not heal", () => {
    const r = pluginThemeReport({ id: "x" });
    expect(r.failed).toBe(1);
    expect(r.lines[0]).toMatch(/^FAIL manifest: .*manifestVersion/);
  });

  it("passes a clean theme and checks soft against hard", () => {
    const r = pluginThemeReport(manifest([theme({ dark: { hard: good, soft } })]));
    expect(r.failed).toBe(0);
    expect(r.lines.join("\n")).toContain("dark: soft text contrast below hard  ok");
  });

  it("reports a dropped variant and still checks the others", () => {
    const { bg: _bg, ...short } = soft; // eslint-disable-line @typescript-eslint/no-unused-vars
    const r = pluginThemeReport(manifest([theme({ dark: { hard: good, soft: short } })]));
    expect(r.lines.join("\n")).toContain("FAIL dark soft: dropped (a token is missing or not #rrggbb)");
    expect(r.failed).toBe(1);
    expect(r.lines.join("\n")).toContain("dark hard");
  });

  it("fails text equal to bg with a suggestion", () => {
    const r = pluginThemeReport(manifest([theme({ dark: { hard: { ...good, text: good.bg } } })]));
    expect(r.failed).toBeGreaterThan(0);
    expect(r.lines.some((l) => l.includes("text / bg") && /FAIL\s+try #/.test(l))).toBe(true);
  });

  it("fails when soft has more text contrast than hard", () => {
    const r = pluginThemeReport(manifest([theme({ dark: { hard: soft, soft: good } })]));
    expect(r.lines.join("\n")).toContain("soft text contrast below hard  FAIL");
  });

  it("says a mode with one contrast uses it, without a failure", () => {
    const r = pluginThemeReport(manifest([theme({ light: { hard: { ...good, bg: "#fdf6e3", surface: "#eee8d5", "surface-raised": "#e0d8c0", text: "#073642", "text-muted": "#3f5560", "accent-text": "#14508a", accent: "#14508a", "accent-ink": "#fdf6e3", danger: "#a02020", "danger-ink": "#fdf6e3", "danger-text": "#a02020", success: "#2f6a1a" } } })]));
    expect(r.lines.join("\n")).toContain("light soft: uses hard");
    expect(r.failed).toBe(0);
  });

  it("passes the theme pack manifest", () => {
    const r = pluginThemeReport(JSON.parse(readFileSync("plugins/theme-pack/manifest.json", "utf8")));
    expect(r.failed).toBe(0);
    expect(r.checks).toBeGreaterThan(250);
  });
});
