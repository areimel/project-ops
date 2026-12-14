import { describe, expect, it } from "vitest";
import { isRunDue, nextRunAt } from "../../electron/features/scheduleCore";

const NOW = Date.UTC(2026, 11, 8, 15, 30);
const H = 3_600_000;
const FIRST = 60_000;

describe("schedule", () => {
  it("nextRunAt", () => {
    expect(nextRunAt(null, 0, NOW, FIRST)).toBeNull();
    expect(nextRunAt(NOW, 0, NOW, FIRST)).toBeNull();
    expect(nextRunAt(null, 6 * H, NOW, FIRST)).toBe(NOW + 60_000);
    expect(nextRunAt(null, 6 * H, NOW, 5_000)).toBe(NOW + 5_000);
    expect(nextRunAt(NOW, 6 * H, NOW + H, FIRST)).toBe(NOW + 6 * H);
    expect(nextRunAt(NOW - 10 * H, 6 * H, NOW, FIRST)).toBe(NOW);
  });
  it("isRunDue", () => {
    expect(isRunDue(null, 6 * H, NOW)).toBe(true);
    expect(isRunDue(null, 0, NOW)).toBe(false);
    expect(isRunDue(NOW, 6 * H, NOW + 6 * H - 1)).toBe(false);
    expect(isRunDue(NOW, 6 * H, NOW + 6 * H)).toBe(true);
  });
});
