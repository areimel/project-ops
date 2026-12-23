import { describe, expect, it } from "vitest";
import { FEATURES, featureRows, healFeatures, isFeatureOn } from "../shared/features";

describe("FEATURES", () => {
  it("lists the eight features in order, with unique ids", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(ids).toEqual(["tasks", "resources", "news", "usage", "ai", "ai-chat", "ai-news", "community-plugins"]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("only depends on known ids, without a cycle", () => {
    const ids = new Set(FEATURES.map((f) => f.id));
    for (const f of FEATURES) for (const d of f.dependsOn) expect(ids.has(d)).toBe(true);
    const walk = (id: string, seen: Set<string>): void => {
      expect(seen.has(id)).toBe(false);
      const next = new Set(seen).add(id);
      for (const d of FEATURES.find((f) => f.id === id)!.dependsOn) walk(d, next);
    };
    for (const f of FEATURES) walk(f.id, new Set());
  });
  it("gives news and usage a dependency on resources", () => {
    const dep = (id: string) => FEATURES.find((f) => f.id === id)!.dependsOn;
    expect(dep("news")).toEqual(["resources"]);
    expect(dep("usage")).toEqual(["resources"]);
    expect(dep("tasks")).toEqual([]);
    expect(dep("resources")).toEqual([]);
  });
  it("keeps the four stable features on by default with no owner", () => {
    for (const id of ["tasks", "resources", "news", "usage"]) {
      const f = FEATURES.find((x) => x.id === id)!;
      expect(f).toMatchObject({ stage: "stable", default: true });
      expect(f.owner).toBeUndefined();
      expect(f.removeBy).toBeUndefined();
    }
  });
  it("marks community plugins experimental and off", () => {
    expect(FEATURES.find((f) => f.id === "community-plugins")).toMatchObject({
      stage: "experimental", default: false, owner: "Alec Reimel", removeBy: "2027-06-30",
    });
  });
  it("has no experimental feature past its removeBy date", () => {
    for (const f of FEATURES.filter((x) => x.stage === "experimental")) {
      expect(f.owner).toBeTruthy();
      expect(f.removeBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(`${f.removeBy}T23:59:59Z`) >= Date.now(), `${f.id} passed its removeBy date: promote it to stable or delete it`).toBe(true);
    }
  });
});

describe("isFeatureOn", () => {
  it("uses the override or the default", () => {
    expect(isFeatureOn("tasks", {})).toBe(true);
    expect(isFeatureOn("community-plugins", {})).toBe(false);
    expect(isFeatureOn("tasks", { tasks: false })).toBe(false);
    expect(isFeatureOn("community-plugins", { "community-plugins": true })).toBe(true);
  });
  it("turns a feature off when its dependency is off, without writing to the overrides", () => {
    const o = Object.freeze({ resources: false, news: true, usage: true });
    expect(isFeatureOn("news", o)).toBe(false);
    expect(isFeatureOn("usage", o)).toBe(false);
    expect(isFeatureOn("news", { ...o, resources: true })).toBe(true);
    const rows = featureRows(o);
    expect(rows.find((r) => r.def.id === "news")).toMatchObject({ on: false, value: true, blockedBy: "Resources" });
    expect(rows.find((r) => r.def.id === "resources")).toMatchObject({ on: false, value: false, blockedBy: null });
    expect(o).toEqual({ resources: false, news: true, usage: true });
  });
});

describe("healFeatures", () => {
  it("gives {} for anything that is not an object", () => {
    for (const x of [undefined, null, [], "x"]) expect(healFeatures(x)).toEqual({});
  });
  it("keeps known ids with boolean values only", () => {
    expect(healFeatures({ tasks: false, bogus: true, news: "no", usage: 1 })).toEqual({ tasks: false });
  });
});

describe("featureRows", () => {
  it("keeps the FEATURES order and reports value and blocker", () => {
    const rows = featureRows({});
    expect(rows.map((r) => r.def.id)).toEqual(FEATURES.map((f) => f.id));
    expect(rows.map((r) => r.value)).toEqual(FEATURES.map((f) => f.default));
    // AI is off by default, so the two features that need it are blocked by it; nothing else is blocked.
    expect(rows.filter((r) => r.blockedBy !== null).map((r) => [r.def.id, r.blockedBy])).toEqual([["ai-chat", "AI"], ["ai-news", "AI"]]);
    expect(featureRows({ ai: true }).every((r) => r.blockedBy === null)).toBe(true);
    expect(featureRows({ "community-plugins": true }).at(-1)).toMatchObject({ on: true, value: true });
  });
});
