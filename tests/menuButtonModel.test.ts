import { describe, expect, it } from "vitest";
import { firstEnabled, flatten, lastEnabled, nextEnabled } from "../renderer/components/common/menuButtonModel";

const items = [{ disabled: true }, {}, { disabled: true }, {}, {}];

describe("menu navigation", () => {
  it("finds the first and last enabled item", () => {
    expect(firstEnabled(items)).toBe(1);
    expect(lastEnabled(items)).toBe(4);
    expect(firstEnabled([{ disabled: true }])).toBe(-1);
    expect(lastEnabled([])).toBe(-1);
  });
  it("moves down and up, skipping disabled items and wrapping", () => {
    expect(nextEnabled(items, 1, 1)).toBe(3);
    expect(nextEnabled(items, 4, 1)).toBe(1);
    expect(nextEnabled(items, 1, -1)).toBe(4);
    expect(nextEnabled(items, 3, -1)).toBe(1);
  });
  it("starts at an end from -1", () => {
    expect(nextEnabled(items, -1, 1)).toBe(1);
    expect(nextEnabled(items, -1, -1)).toBe(4);
  });
  it("returns -1 with nothing enabled", () => {
    expect(nextEnabled([{ disabled: true }], 0, 1)).toBe(-1);
    expect(nextEnabled([], 0, 1)).toBe(-1);
  });
  it("flattens groups with a running index", () => {
    const flat = flatten([{ items: ["a", "b"] }, { items: [] }, { items: ["c"] }]);
    expect(flat.map((f) => [f.item, f.group, f.index])).toEqual([["a", 0, 0], ["b", 0, 1], ["c", 2, 2]]);
  });
});
