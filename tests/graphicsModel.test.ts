import { describe, expect, it } from "vitest";
import { barcodeBars, fileSerial, splitSerial } from "../renderer/components/common/graphicsModel";

describe("fileSerial", () => {
  it("groups the first 12 hex chars", () => expect(fileSerial("0123456789abcdef")).toBe("PO-0123-4567-89AB"));
  it("copes with short and non-hex ids", () => {
    expect(fileSerial("zz1")).toBe("PO-1000-0000-0000");
    expect(fileSerial("")).toBe("PO-0000-0000-0000");
  });
});

describe("barcodeBars", () => {
  it("is deterministic with guard bars and in-range widths", () => {
    const a = barcodeBars("0123456789abcdef");
    expect(a).toEqual(barcodeBars("0123456789abcdef"));
    expect(a.bars.length).toBe(16 + 4);
    expect(a.bars.every((b) => b.w >= 1 && b.w <= 3)).toBe(true);
    const last = a.bars[a.bars.length - 1];
    expect(last.x + last.w).toBe(a.width);
  });
  it("differs per id and survives junk", () => {
    expect(barcodeBars("ffff").bars).not.toEqual(barcodeBars("0000").bars);
    expect(barcodeBars("").bars.length).toBeGreaterThan(2);
  });
});

describe("splitSerial", () => {
  it("splits at the last dash", () => {
    expect(splitSerial("DT-0023")).toEqual({ code: "DT", no: "0023" });
    expect(splitSerial("A-B-0007")).toEqual({ code: "A-B", no: "0007" });
  });
  it("has no code without a dash", () => expect(splitSerial("0023")).toEqual({ code: "", no: "0023" }));
});
