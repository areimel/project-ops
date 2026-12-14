import { describe, expect, it } from "vitest";
import { RENEWAL_ROW_DAYS, statusLine, usageAttention, withNewsAttention, type AttentionItem, type AttentionKind } from "../../renderer/apps/dashboard/intelModel";
import type { Meter, ServiceView } from "../../shared/usage/services";

// Local noon, so the local calendar day of `now` is the 8th whatever the zone.
const NOW = new Date(2026, 11, 8, 12).getTime();

function meter(o: Partial<Meter> = {}): Meter {
  return {
    key: "actions-minutes", label: "Actions minutes", unit: "min", period: "month",
    used: 100, limit: 2000, source: "live", fetchedAt: null, ...o,
  };
}

let n = 0;
function service(o: Partial<ServiceView> = {}): ServiceView {
  n += 1;
  return {
    id: String(n).padStart(16, "0"), createdAt: n, updatedAt: n, name: `Service ${n}`, provider: "custom",
    account: "", accountKind: "user", url: null, plan: "", renewal: null, notes: "", meters: [],
    lastError: null, lastFetchedAt: null, hasToken: false, ...o,
  };
}

describe("usageAttention", () => {
  it("gives a danger row for a meter over its limit, with the amounts", () => {
    const rows = usageAttention([service({ name: "GitHub", meters: [meter({ used: 2140 })] })], NOW);
    expect(rows).toEqual([{ kind: "usage", projectId: null, name: "GitHub", detail: "Actions minutes 2\u00a0140 / 2\u00a0000\u00a0min", tone: "danger" }]);
  });

  it("uses the most over meter when several are over", () => {
    const rows = usageAttention([service({
      meters: [meter({ key: "a", label: "A", used: 2100 }), meter({ key: "b", label: "B", used: 4000 })],
    })], NOW);
    expect(rows.map((r) => r.detail)).toEqual(["B 4\u00a0000 / 2\u00a0000\u00a0min"]);
    expect(rows).toHaveLength(1);
  });

  it("gives an accent row for a meter at 80 % or more but not over, and none below", () => {
    const near = usageAttention([service({ meters: [meter({ used: 1600 })] })], NOW);
    expect(near).toHaveLength(1);
    expect(near[0]).toMatchObject({ tone: "accent", detail: "Actions minutes 1\u00a0600 / 2\u00a0000\u00a0min" });
    expect(usageAttention([service({ meters: [meter({ used: 1599 })] })], NOW)).toEqual([]);
  });

  it("makes no row for a meter without a limit or without a value", () => {
    expect(usageAttention([service({ meters: [meter({ limit: null, used: 9999 })] })], NOW)).toEqual([]);
    expect(usageAttention([service({ meters: [meter({ used: null })] })], NOW)).toEqual([]);
  });

  it("gives one usage row per flag: a near meter and a renewal are two rows", () => {
    const rows = usageAttention([service({ meters: [meter({ used: 1800 })], renewal: "2026-12-10" })], NOW);
    expect(rows.map((r) => r.tone)).toEqual(["accent", "accent"]);
    expect(rows.map((r) => r.detail)).toEqual(["Actions minutes 1\u00a0800 / 2\u00a0000\u00a0min", "Renews in 2 days"]);
  });

  it("gives a renewal row at 0 and 7 days, and none at 8, before today or after a far date", () => {
    expect(RENEWAL_ROW_DAYS).toBe(7);
    expect(usageAttention([service({ renewal: "2026-12-08" })], NOW)).toEqual([
      { kind: "usage", projectId: null, name: expect.any(String), detail: "Renews today", tone: "accent" },
    ]);
    expect(usageAttention([service({ renewal: "2026-12-15" })], NOW)[0]).toMatchObject({ detail: "Renews in 7 days", tone: "accent" });
    expect(usageAttention([service({ renewal: "2026-12-16" })], NOW)).toEqual([]);
    expect(usageAttention([service({ renewal: "2026-12-07" })], NOW)).toEqual([]);
    expect(usageAttention([service({ renewal: "2026-12-09" })], NOW)[0].detail).toBe("Renews in 1 day");
  });

  it("gives a muted row carrying the error for a failed fetch", () => {
    const rows = usageAttention([service({ lastError: "Token was rejected." })], NOW);
    expect(rows).toEqual([{ kind: "usage", projectId: null, name: expect.any(String), detail: "Token was rejected.", tone: "muted" }]);
  });

  it("lists the most severe first, and makes no row for a healthy service", () => {
    const rows = usageAttention([
      service({ name: "Quiet" }),
      service({ name: "Broke", lastError: "Nope." }),
      service({ name: "Soon", renewal: "2026-12-10" }),
      service({ name: "Full", meters: [meter({ used: 3000 })] }),
    ], NOW);
    expect(rows.map((r) => [r.name, r.tone])).toEqual([["Full", "danger"], ["Soon", "accent"], ["Broke", "muted"]]);
  });
});

describe("news attention rows", () => {
  const row = (kind: AttentionKind, tone: AttentionItem["tone"]): AttentionItem => ({ kind, projectId: null, name: kind, detail: "", tone });

  it("go after the task rows and before the first lesser row", () => {
    const base = [row("missing", "danger"), row("tasks", "danger"), row("dirty", "accent"), row("stale", "muted")];
    expect(withNewsAttention(base, [row("news", "danger")]).map((r) => r.kind)).toEqual(["missing", "tasks", "news", "dirty", "stale"]);
    expect(withNewsAttention([row("dirty", "accent")], [row("news", "danger")]).map((r) => r.kind)).toEqual(["news", "dirty"]);
    expect(withNewsAttention([], [row("news", "danger")]).map((r) => r.kind)).toEqual(["news"]);
  });

  it("are not counted by the status line", () => {
    expect(statusLine([row("news", "danger")], []).clear).toBe(true);
  });
});
