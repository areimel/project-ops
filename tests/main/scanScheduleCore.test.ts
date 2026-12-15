import { describe, expect, it } from "vitest";
import { FIRST_RUN_DELAY_MS, scanIntervalMs, shouldAutoScan, type AutoScanInput } from "../../electron/features/scanScheduleCore";

const BOOT = Date.UTC(2026, 11, 15, 9, 0);
const MIN = 60_000;
const base: AutoScanInput = {
  settings: { autoScan: true, autoScanMinutes: 15 },
  lastFinishedAt: null, startedUpAt: BOOT, now: BOOT + FIRST_RUN_DELAY_MS, rootCount: 2, scanning: false,
};

describe("scanIntervalMs", () => {
  it("is the minutes in ms, or 0 when off", () => {
    expect(scanIntervalMs({ autoScan: true, autoScanMinutes: 15 })).toBe(15 * MIN);
    expect(scanIntervalMs({ autoScan: true, autoScanMinutes: 1 })).toBe(MIN);
    expect(scanIntervalMs({ autoScan: false, autoScanMinutes: 15 })).toBe(0);
  });
});

describe("shouldAutoScan", () => {
  it("runs the first scan once the start delay has passed", () => {
    expect(shouldAutoScan(base)).toBe(true);
    expect(shouldAutoScan({ ...base, now: BOOT + FIRST_RUN_DELAY_MS - 1 })).toBe(false);
  });
  it("then waits a full interval after the last finished scan, manual or automatic", () => {
    const last = BOOT + 5 * MIN;
    expect(shouldAutoScan({ ...base, lastFinishedAt: last, now: last + 15 * MIN - 1 })).toBe(false);
    expect(shouldAutoScan({ ...base, lastFinishedAt: last, now: last + 15 * MIN })).toBe(true);
    expect(shouldAutoScan({ ...base, settings: { autoScan: true, autoScanMinutes: 1 }, lastFinishedAt: last, now: last + MIN })).toBe(true);
  });
  it("a manual scan before the start delay counts as the first one", () => {
    expect(shouldAutoScan({ ...base, lastFinishedAt: BOOT + 1_000 })).toBe(false);
  });
  it("never runs when off, with no scan folders, or while a scan runs", () => {
    expect(shouldAutoScan({ ...base, settings: { autoScan: false, autoScanMinutes: 15 } })).toBe(false);
    expect(shouldAutoScan({ ...base, rootCount: 0 })).toBe(false);
    expect(shouldAutoScan({ ...base, scanning: true })).toBe(false);
  });
  it("a last scan time in the future (clock set back) counts as due", () => {
    expect(shouldAutoScan({ ...base, lastFinishedAt: base.now + 60 * MIN })).toBe(true);
    expect(shouldAutoScan({ ...base, lastFinishedAt: base.now + 60 * MIN, scanning: true })).toBe(false);
  });
  it("catches up after a sleep: one scan, not one per missed interval", () => {
    expect(shouldAutoScan({ ...base, lastFinishedAt: BOOT, now: BOOT + 10 * 60 * MIN })).toBe(true);
  });
});
