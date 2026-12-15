import { describe, expect, it } from "vitest";
import { intervalOptions, minutesLabel } from "../renderer/settings/intervalOptions";
import { SCAN_INTERVAL_CHOICES, scanIntervalLabel, scanIntervalOptions } from "../renderer/settings/scanSettingsModel";

describe("minutesLabel", () => {
  it("uses hours for whole hours and singular forms", () => {
    expect([1, 5, 15, 60, 90, 120, 720].map(minutesLabel))
      .toEqual(["1 minute", "5 minutes", "15 minutes", "1 hour", "90 minutes", "2 hours", "12 hours"]);
  });
});

describe("scanIntervalOptions", () => {
  it("offers 2 hours down to 1 minute", () => {
    expect(scanIntervalOptions(15).map((o) => o.label))
      .toEqual(["2 hours", "1 hour", "30 minutes", "15 minutes", "5 minutes", "1 minute"]);
    expect(scanIntervalLabel(15)).toBe("15 minutes");
  });
  it("adds a stored value that is not in the list, longest first", () => {
    expect(scanIntervalOptions(45).map((o) => o.value)).toEqual([120, 60, 45, 30, 15, 5, 1]);
    expect(scanIntervalLabel(45)).toBe("45 minutes");
    expect(scanIntervalLabel(240)).toBe("4 hours");
  });
  it("does not change the choices list it was given", () => {
    intervalOptions(SCAN_INTERVAL_CHOICES, 45);
    expect(SCAN_INTERVAL_CHOICES).toHaveLength(6);
  });
});
