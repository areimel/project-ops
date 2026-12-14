import { describe, expect, it } from "vitest";
import {
  isHeld, shouldScroll, STRIP_MIN_SECONDS, STRIP_SPEED, stripDuration, stripMode, toggleLabel,
} from "../renderer/components/common/newsStripModel";

describe("stripDuration", () => {
  it("is width over speed", () => {
    expect(stripDuration(STRIP_SPEED * 60)).toBe(60);
    expect(stripDuration(1000, 100)).toBe(10);
  });
  it("keeps a constant speed: double the width, double the time", () => {
    expect(stripDuration(4000) / stripDuration(2000)).toBeCloseTo(2);
  });
  it("clamps to a minimum", () => {
    expect(stripDuration(10)).toBe(STRIP_MIN_SECONDS);
    expect(stripDuration(0)).toBe(STRIP_MIN_SECONDS);
    expect(stripDuration(Number.NaN)).toBe(STRIP_MIN_SECONDS);
  });
  it("falls back to the default speed for a bad speed", () => {
    expect(stripDuration(4800, 0)).toBe(stripDuration(4800));
    expect(stripDuration(4800, -5)).toBe(stripDuration(4800));
  });
});

describe("shouldScroll", () => {
  it("scrolls only when the track is wider than the viewport", () => {
    expect(shouldScroll(900, 800)).toBe(true);
    expect(shouldScroll(800, 800)).toBe(false);
    expect(shouldScroll(300, 800)).toBe(false);
  });
  it("does not scroll before it is measured", () => {
    expect(shouldScroll(900, 0)).toBe(false);
    expect(shouldScroll(0, 0)).toBe(false);
  });
});

describe("stripMode", () => {
  it("is reduced whatever the widths when motion is reduced", () => {
    expect(stripMode(true, 5000, 800)).toBe("reduced");
  });
  it("loops when it overflows and stays when it fits", () => {
    expect(stripMode(false, 5000, 800)).toBe("scroll");
    expect(stripMode(false, 200, 800)).toBe("static");
  });
});

describe("isHeld and toggleLabel", () => {
  it("holds for any of the three reasons", () => {
    expect(isHeld({ userPaused: false, hover: false, focus: false })).toBe(false);
    expect(isHeld({ userPaused: true, hover: false, focus: false })).toBe(true);
    expect(isHeld({ userPaused: false, hover: true, focus: false })).toBe(true);
    expect(isHeld({ userPaused: false, hover: false, focus: true })).toBe(true);
  });
  it("names the action", () => {
    expect(toggleLabel(false)).toBe("Pause news");
    expect(toggleLabel(true)).toBe("Play news");
  });
});
