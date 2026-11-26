import { describe, expect, it } from "vitest";
import { healSidebarState, isCollapsed, SIDEBAR_FOLD_BELOW } from "../../renderer/apps/dashboard/sidebarState";

describe("healSidebarState", () => {
  it("keeps a boolean choice", () => {
    expect(healSidebarState({ collapsed: true })).toEqual({ collapsed: true });
    expect(healSidebarState({ collapsed: false })).toEqual({ collapsed: false });
  });
  it("turns anything else into no choice", () => {
    for (const raw of [null, undefined, 1, "x", [], {}, { collapsed: "yes" }, { collapsed: 0 }]) {
      expect(healSidebarState(raw)).toEqual({ collapsed: null });
    }
  });
});

describe("isCollapsed", () => {
  it("folds a narrow window when nothing is stored", () => {
    expect(isCollapsed({ collapsed: null }, SIDEBAR_FOLD_BELOW - 1)).toBe(true);
    expect(isCollapsed({ collapsed: null }, SIDEBAR_FOLD_BELOW)).toBe(false);
  });
  it("lets the stored choice win at any width", () => {
    expect(isCollapsed({ collapsed: false }, 600)).toBe(false);
    expect(isCollapsed({ collapsed: true }, 2560)).toBe(true);
  });
});
