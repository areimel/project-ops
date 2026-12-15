import { describe, expect, it } from "vitest";
import { APP_ICONS, APP_ICON_IDS, DEFAULT_APP_ICON, GLYPH_PATH, appIconSvg, appIconVariant, isAppIconId } from "../shared/appIcon";

describe("app icon variants", () => {
  it("has one variant per id, in order, with distinct colours", () => {
    expect(APP_ICONS.map((v) => v.id)).toEqual([...APP_ICON_IDS]);
    for (const v of APP_ICONS) {
      expect(v.label).not.toBe("");
      expect(v.bg).toMatch(/^#[0-9a-f]{6}$/);
      expect(v.fg).toMatch(/^#[0-9a-f]{6}$/);
      expect(v.bg).not.toBe(v.fg);
    }
    expect(isAppIconId(DEFAULT_APP_ICON)).toBe(true);
  });

  it("recognises only known ids", () => {
    expect(isAppIconId("orange")).toBe(true);
    expect(isAppIconId("blue")).toBe(false);
    expect(isAppIconId(1)).toBe(false);
  });

  it("builds an SVG with the tile, the glyph and the variant's colours", () => {
    const v = appIconVariant("light");
    const svg = appIconSvg(v, 256);
    expect(svg).toContain('viewBox="0 0 256 256"');
    expect(svg).toContain(`fill="${v.bg}"`);
    expect(svg).toContain(`fill="${v.fg}"`);
    expect(svg).toContain(GLYPH_PATH);
  });

  it("centres the glyph: its 18-unit body spans equal margins", () => {
    const svg = appIconSvg(APP_ICONS[0], 100);
    const m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(svg);
    expect(m).not.toBeNull();
    const [tx, ty, s] = m!.slice(1).map(Number);
    const left = tx + 3 * s;
    const right = 100 - (tx + 21 * s);
    expect(left).toBeCloseTo(right, 1);
    expect(ty).toBeCloseTo(tx, 3);
  });
});
