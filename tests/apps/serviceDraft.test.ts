import { describe, expect, it } from "vitest";
import {
  blankMeter, draftOf, draftPatch, draftProblem, limitPresets, meterKey, newDraft, parseAmount, tokenProblem, withProvider,
} from "../../renderer/apps/resources/serviceDraft";
import type { ServiceView } from "../../shared/usage/services";

const github: ServiceView = {
  id: "a000000000000001", createdAt: 1, updatedAt: 1, name: "GitHub", provider: "github", account: "areimel", accountKind: "user",
  url: "https://github.com/settings/billing", plan: "Free", renewal: null, notes: "", lastError: null, lastFetchedAt: 5, hasToken: true,
  meters: [{ key: "actions-minutes", label: "Actions minutes", unit: "min", period: "month", used: 1640, limit: 2000, source: "live", fetchedAt: 5 }],
};
const custom: ServiceView = {
  ...github, id: "a000000000000002", name: "Supabase", provider: "custom", account: "", hasToken: false,
  meters: [{ key: "db", label: "Database", unit: "MB", period: "none", used: 310, limit: 500, source: "manual", fetchedAt: null }],
};

describe("new draft", () => {
  it("starts a live provider with its preset meter and a custom one empty", () => {
    expect(newDraft("github").meters.map((m) => [m.key, m.limit, m.source])).toEqual([["actions-minutes", "2000", "live"]]);
    expect(withProvider(newDraft("github"), "custom").meters).toEqual([]);
    expect(withProvider({ ...newDraft("github"), account: "x" }, "custom").account).toBe("");
  });
  it("sends every field with the provider", () => {
    const d = { ...newDraft("github"), name: " Git  Hub ", account: "areimel", url: "https://github.com/", renewal: "2027-01-05" };
    expect(draftPatch(null, d)).toMatchObject({
      provider: "github", name: "Git Hub", account: "areimel", url: "https://github.com/", renewal: "2027-01-05", plan: "", notes: "",
    });
  });
});

describe("problems", () => {
  it("needs a name, and an account for a live provider", () => {
    expect(draftProblem(newDraft("github"))).toMatchObject({ name: expect.any(String), account: expect.any(String) });
    expect(draftProblem({ ...newDraft("custom"), name: "X" })).toBeNull();
  });
  it("checks the address, the date, labels and amounts", () => {
    const base = { ...newDraft("custom"), name: "X" };
    expect(draftProblem({ ...base, url: "http://x.test" })?.url).toBeDefined();
    expect(draftProblem({ ...base, renewal: "2027-13-40" })?.renewal).toBeDefined();
    expect(draftProblem({ ...base, meters: [blankMeter([])] })?.meters).toBeDefined();
    expect(draftProblem({ ...base, meters: [{ ...blankMeter([]), label: "A", used: "lots" }] })?.meters).toBeDefined();
    expect(draftProblem({ ...base, meters: [{ ...blankMeter([]), label: "A", used: "1,5", limit: "" }] })).toBeNull();
  });
  it("checks a typed token's shape, not an empty one", () => {
    expect(tokenProblem("")).toBeUndefined();
    expect(tokenProblem("ghp_abcdef123456")).toBeUndefined();
    expect(tokenProblem("has space in it")).toBeDefined();
  });
});

describe("edit patch", () => {
  it("is null when nothing changed, a live meter's used value included", () => {
    expect(draftPatch(github, draftOf(github))).toBeNull();
    const d = draftOf(github);
    d.meters[0].used = "5";
    expect(draftPatch(github, d)).toBeNull();
  });
  it("sends only what changed", () => {
    const d = { ...draftOf(github), plan: "Pro", url: "" };
    expect(draftPatch(github, d)).toEqual({ plan: "Pro", url: null });
    const m = draftOf(github);
    m.meters[0].limit = "3000";
    expect(draftPatch(github, m)?.meters?.[0]).toMatchObject({ key: "actions-minutes", limit: 3000 });
  });
  it("treats a manual meter's used value as an edit, and an empty limit as none", () => {
    const d = draftOf(custom);
    d.meters[0].used = "400";
    d.meters[0].limit = "";
    expect(draftPatch(custom, d)?.meters?.[0]).toMatchObject({ used: 400, limit: null });
  });
  it("gives a new custom meter a key from its label, free among the others", () => {
    const d = draftOf(custom);
    d.meters.push({ ...blankMeter(["db"]), label: "Database", unit: "GB" });
    const keys = draftPatch(custom, d)?.meters?.map((m) => m.key);
    expect(keys).toEqual(["db", "database"]);
    const dup = draftOf(custom);
    dup.meters.push({ ...blankMeter(["db"]), label: "db" });
    expect(draftPatch(custom, dup)?.meters?.map((m) => m.key)).toEqual(["db", "db-2"]);
  });
});

describe("helpers", () => {
  it("makes meter keys", () => {
    expect(meterKey("Edge requests (EU)", [])).toBe("edge-requests-eu");
    expect(meterKey("", [])).toBe("meter");
    expect(meterKey("", ["meter"])).toBe("meter-2");
    expect(meterKey("x".repeat(80), []).length).toBeLessThanOrEqual(32);
  });
  it("parses amounts", () => {
    expect([parseAmount(""), parseAmount(" 12 "), parseAmount("1,5"), parseAmount("-1"), parseAmount("abc")]).toEqual([null, 12, 1.5, null, null]);
  });
  it("offers GitHub's plan limits only", () => {
    expect(limitPresets("github", "actions-minutes").map((p) => p.limit)).toEqual([2000, 3000]);
    expect(limitPresets("cloudflare", "workers-requests")).toEqual([]);
  });
});
