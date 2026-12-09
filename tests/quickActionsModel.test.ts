import { describe, expect, it } from "vitest";
import { canRescan, scanLine } from "../renderer/shell/quickActionsModel";

const DAY = 86_400_000;

describe("scanLine", () => {
  it("says Scanning while a scan runs", () => expect(scanLine(true, 5, 10)).toBe("Scanning…"));
  it("says there was none", () => expect(scanLine(false, null, 10)).toBe("No scan yet"));
  it("shows the relative time", () => expect(scanLine(false, 0, 3 * DAY)).toBe("Last scan 3 days ago"));
});

describe("canRescan", () => {
  it("needs a root and no running scan", () => {
    expect(canRescan(false, 1)).toBe(true);
    expect(canRescan(false, 0)).toBe(false);
    expect(canRescan(true, 2)).toBe(false);
  });
});
