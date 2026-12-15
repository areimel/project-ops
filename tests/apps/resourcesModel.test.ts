import { describe, expect, it } from "vitest";
import {
  formatAmount, freshnessLabel, meterAmounts, meterLevel, meterPercent, nextRefreshLabel, plateReadouts, providerIcon, renewalCode,
  renewalCountdown, renewalRows, resetLabel, resetsIn, serviceLevel, sortServices, titleCount,
} from "../../renderer/apps/resources/resourcesModel";
import type { Meter, ServiceView } from "../../shared/usage/services";

const meter = (used: number | null, limit: number | null, o: Partial<Meter> = {}): Meter =>
  ({ key: "m", label: "M", unit: "min", period: "month", used, limit, source: "live", fetchedAt: null, ...o });
let n = 0;
const service = (name: string, meters: Meter[] = [], o: Partial<ServiceView> = {}): ServiceView => {
  n += 1;
  return {
    id: String(n).padStart(16, "0"), createdAt: 1, updatedAt: 1, name, provider: "custom", account: "", accountKind: "user", url: null,
    plan: "", renewal: null, notes: "", meters, lastError: null, lastFetchedAt: null, hasToken: false, ...o,
  };
};
// 2026-12-08 12:00 local
const NOW = new Date(2026, 11, 8, 12, 0, 0).getTime();

describe("meterLevel and meterPercent", () => {
  it("is none without a limit or a value", () => {
    expect(meterLevel(meter(null, 100))).toBe("none");
    expect(meterLevel(meter(50, null))).toBe("none");
    expect(meterPercent(meter(50, null))).toBeNull();
  });
  it("warns from 80 percent and flags over from 100", () => {
    expect(meterLevel(meter(79, 100))).toBe("ok");
    expect(meterLevel(meter(80, 100))).toBe("warn");
    expect(meterLevel(meter(99, 100))).toBe("warn");
    expect(meterLevel(meter(100, 100))).toBe("over");
    expect(meterPercent(meter(1640, 2000))).toBe(82);
    expect(meterPercent(meter(150, 100))).toBe(150);
    expect(meterLevel(meter(0, 100))).toBe("ok");
  });
});

describe("formatAmount", () => {
  it("groups thousands and goes compact from 10 000", () => {
    expect(formatAmount(1640, "min")).toBe("1 640 min");
    expect(formatAmount(310, "MB")).toBe("310 MB");
    expect(formatAmount(2.5, "GB")).toBe("2.5 GB");
    expect(formatAmount(12_345, "req")).toBe("12.3 k req");
    expect(formatAmount(100_000, "req")).toBe("100 k req");
    expect(formatAmount(2_400_000, "")).toBe("2.4 M");
  });
  it("writes used / limit, with a dash for what is missing", () => {
    expect(meterAmounts(meter(1640, 2000))).toBe("1 640 / 2 000 min");
    expect(meterAmounts(meter(null, 2000))).toBe("– / 2 000 min");
    expect(meterAmounts(meter(5, null))).toBe("5 min");
    expect(meterAmounts(meter(null, null))).toBe("–");
  });
});

describe("resets", () => {
  const at = Date.UTC(2026, 11, 8, 19, 0, 0);
  it("counts to the next UTC midnight or the 1st", () => {
    expect(resetsIn("day", at)).toBe(5 * 3_600_000);
    expect(resetsIn("month", at)).toBe(Date.UTC(2027, 0, 1) - at);
    expect(resetsIn("none", at)).toBeNull();
  });
  it("labels in hours up to a day and a half, then days", () => {
    expect(resetLabel("day", at)).toBe("resets in 5 h");
    expect(resetLabel("month", at)).toBe("resets in 24 d");
    expect(resetLabel("day", Date.UTC(2026, 11, 8, 23, 59, 59))).toBe("resets in under 1 h");
    expect(resetLabel("none", at)).toBeNull();
  });
});

describe("freshness and next refresh", () => {
  it("words the age", () => {
    expect(freshnessLabel(null, NOW)).toBe("Not fetched yet");
    expect(freshnessLabel(NOW - 20_000, NOW)).toBe("Updated just now");
    expect(freshnessLabel(NOW - 5 * 60_000, NOW)).toBe("Updated 5 min ago");
    expect(freshnessLabel(NOW - 3 * 3_600_000, NOW)).toBe("Updated 3 h ago");
    expect(freshnessLabel(NOW - 72 * 3_600_000, NOW)).toBe("Updated 3 d ago");
  });
  it("words the next run", () => {
    expect(nextRefreshLabel(null, NOW)).toBe("off");
    expect(nextRefreshLabel(NOW + 30_000, NOW)).toBe("soon");
    expect(nextRefreshLabel(NOW + 20 * 60_000, NOW)).toBe("in 20 min");
    expect(nextRefreshLabel(NOW + 6 * 3_600_000, NOW)).toBe("in 6 h");
  });
});

describe("renewals", () => {
  it("counts local calendar days", () => {
    expect(renewalCountdown("2026-12-20", NOW)).toBe(12);
    expect(renewalCountdown("2026-12-08", NOW)).toBe(0);
    expect(renewalCountdown("2026-12-05", NOW)).toBe(-3);
    expect(renewalCountdown(null, NOW)).toBeNull();
    expect(renewalCountdown("nope", NOW)).toBeNull();
    expect([renewalCode(12), renewalCode(0), renewalCode(-3)]).toEqual(["T-12", "Today", "T+3"]);
  });
  it("lists soonest first, keeps a past date for 30 days as overdue and drops older ones", () => {
    const rows = renewalRows([
      service("Far", [], { renewal: "2027-06-01" }), service("Soon", [], { renewal: "2026-12-20" }),
      service("Late", [], { renewal: "2026-12-01" }), service("Old", [], { renewal: "2026-10-01" }), service("None"),
    ], NOW);
    expect(rows.map((r) => [r.name, r.days, r.overdue])).toEqual([["Late", -7, true], ["Soon", 12, false], ["Far", 175, false]]);
  });
});

describe("plate, sort and title", () => {
  const ok = service("Beta", [meter(10, 100)]);
  const warn = service("Alpha", [meter(85, 100)], { renewal: "2026-12-30" });
  const over = service("Zed", [meter(10, 100), meter(120, 100, { key: "x" })], { renewal: "2027-03-01" });
  const bare = service("Cee", [meter(null, null)], { renewal: "2026-12-08" });
  it("takes the worst meter for a service", () => {
    expect(serviceLevel(over)).toBe("over");
    expect(serviceLevel(bare)).toBe("none");
  });
  it("counts services, near, over and renewals from today to 30 days", () => {
    expect(plateReadouts([ok, warn, over, bare], NOW)).toEqual({ services: 4, nearLimit: 1, over: 1, renewalsSoon: 2 });
    expect(plateReadouts([], NOW)).toEqual({ services: 0, nearLimit: 0, over: 0, renewalsSoon: 0 });
  });
  it("sorts over, then near the limit, then by name", () => {
    expect(sortServices([ok, bare, warn, over]).map((s) => s.name)).toEqual(["Zed", "Alpha", "Beta", "Cee"]);
  });
  it("titles by what needs a look, else the count", () => {
    expect(titleCount({ services: 4, nearLimit: 1, over: 1, renewalsSoon: 0 })).toBe("2 services near a limit");
    expect(titleCount({ services: 1, nearLimit: 0, over: 0, renewalsSoon: 0 })).toBe("1 service");
    expect(titleCount({ services: 0, nearLimit: 0, over: 0, renewalsSoon: 0 })).toBeUndefined();
  });
});

describe("providerIcon", () => {
  it("names a mark per provider", () => {
    expect(providerIcon("github")).toBe("github");
    expect(providerIcon("cloudflare")).toBe("cloud");
    expect(providerIcon("custom")).toBe("server");
  });
});
