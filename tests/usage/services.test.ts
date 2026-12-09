import { describe, expect, it } from "vitest";
import {
  PROVIDER_METERS, SERVICE_MESSAGES, healMeters, healService, healServicePatch, normalizeMeters, servicePatchProblem,
} from "../../shared/usage/services";

const manual = (key: string, extra: object = {}) => ({ key, label: key.toUpperCase(), unit: "GB", period: "none", used: 1, limit: 10, ...extra });

describe("healService", () => {
  it("needs a name", () => {
    expect(healService({ name: "  " })).toBeNull();
    expect(healService(null)).toBeNull();
    expect(healService({ name: "Vercel" })?.provider).toBe("custom");
  });

  it("fixes live provider meters to the presets and keeps limit and used", () => {
    const s = healService({ name: "GH", provider: "github", account: "me", meters: [
      { key: "actions-minutes", label: "Hacked", unit: "x", period: "day", used: 50, limit: 3000, source: "manual", fetchedAt: 7 },
      manual("extra"),
    ] });
    expect(s?.meters).toEqual([{ ...PROVIDER_METERS.github[0], used: 50, limit: 3000, fetchedAt: 7 }]);
  });

  it("gives a live provider its presets when none are stored", () => {
    expect(healService({ name: "CF", provider: "cloudflare", account: "abc" })?.meters).toEqual([...PROVIDER_METERS.cloudflare]);
  });

  it("makes custom meters manual and drops duplicate keys", () => {
    const s = healService({ name: "X", meters: [manual("a", { source: "live" }), manual("a", { label: "dup" }), manual("b")] });
    expect(s?.meters.map((m) => [m.key, m.source])).toEqual([["a", "manual"], ["b", "manual"]]);
  });

  it("limit 0 means no limit; bad url is dropped; custom has no account", () => {
    const s = healService({ name: "X", account: "me", url: "http://x.com", meters: [manual("a", { limit: 0 })] });
    expect(s?.meters[0].limit).toBeNull();
    expect(s?.url).toBeNull();
    expect(s?.account).toBe("");
  });

  it("caps meters at 8", () => {
    expect(healMeters(Array.from({ length: 12 }, (_, i) => manual(`m${i}`)))).toHaveLength(8);
  });

  it("normalizeMeters on custom marks all manual", () => {
    expect(normalizeMeters("custom", [{ ...PROVIDER_METERS.github[0] }])[0].source).toBe("manual");
  });
});

describe("healServicePatch and servicePatchProblem", () => {
  it("keeps valid keys only", () => {
    expect(healServicePatch({ name: "A", url: "https://a.io", lastError: "x", nope: 1, renewal: "2027-01-02" }))
      .toEqual({ name: "A", url: "https://a.io/", renewal: "2027-01-02" });
    expect(healServicePatch({ url: "", renewal: null })).toEqual({ url: null, renewal: null });
    expect(healServicePatch("x")).toEqual({});
  });

  it("reports problems", () => {
    expect(servicePatchProblem({}, true)).toBe(SERVICE_MESSAGES.name);
    expect(servicePatchProblem({ name: "" }, false)).toBe(SERVICE_MESSAGES.name);
    expect(servicePatchProblem({}, false)).toBeNull();
    expect(servicePatchProblem({ name: "A", url: "http://a.io" }, true)).toBe(SERVICE_MESSAGES.url);
    expect(servicePatchProblem({ name: "A", renewal: "tomorrow" }, false)).toBe(SERVICE_MESSAGES.renewal);
    expect(servicePatchProblem({ name: "A", provider: "github" }, true)).toBe(SERVICE_MESSAGES.account);
    expect(servicePatchProblem({ name: "A", provider: "github", account: "me" }, true)).toBeNull();
  });
});
