import { describe, expect, it } from "vitest";
import { TEST_REPLY_MAX, dropsKey, pickProfileId, sameDestination, testReply, switchedOff } from "../../electron/features/ai/profilesCore";

const ids = ["1000000000000001", "1000000000000002", "1000000000000003"];
const [a, b, c] = ids;

describe("pickProfileId", () => {
  it("takes an explicit profile that exists, else the role's, the default, the first", () => {
    expect(pickProfileId({ profileId: c, role: "chat" }, { chat: b }, a, ids)).toBe(c);
    expect(pickProfileId({ profileId: "ffffffffffffffff", role: "chat" }, { chat: b }, a, ids)).toBe(b);
    expect(pickProfileId({ role: "plugins" }, { chat: b }, c, ids)).toBe(c);
    expect(pickProfileId({ role: "plugins" }, {}, null, ids)).toBe(a);
    expect(pickProfileId({ profileId: a, role: "plugins" }, {}, null, [])).toBeNull();
  });
});

describe("dropsKey", () => {
  const current = { baseUrl: "http://homelab:8000/v1" };
  it("drops the key when the scheme, host or port changes, to or from the provider's own address too", () => {
    for (const baseUrl of ["https://homelab:8000/v1", "http://other:8000/v1", "http://homelab:9000/v1", ""]) {
      expect(dropsKey(current, { baseUrl }), baseUrl).toBe(true);
    }
    expect(dropsKey({ baseUrl: "" }, { baseUrl: "https://proxy.example.net/v1" })).toBe(true);
  });
  it("keeps it for a new path and for a patch without an address", () => {
    expect(dropsKey(current, { baseUrl: "http://homelab:8000/v2" })).toBe(false);
    expect(dropsKey(current, { model: "other" })).toBe(false);
  });
});

describe("sameDestination", () => {
  it("compares provider and address", () => {
    const one = { provider: "openai" as const, baseUrl: "" };
    expect(sameDestination(one, { ...one })).toBe(true);
    expect(sameDestination(one, { ...one, baseUrl: "https://x.example.net" })).toBe(false);
  });
});

describe("testReply", () => {
  it("is one line, cut short, and says when there is no text", () => {
    expect(testReply("  rea\ndy \t now ")).toBe("rea dy now");
    expect(testReply("x".repeat(500))).toHaveLength(TEST_REPLY_MAX);
    expect(testReply(" \n ")).toBe("The model answered with no text.");
  });
});

describe("switchedOff", () => {
  const all = { ai: true, "ai-chat": true };

  it("names what a change took down, by the flag or by what it depends on", () => {
    expect(switchedOff(all, { ...all, "ai-chat": false })).toEqual({ ai: false, chat: true });
    expect(switchedOff(all, { ...all, ai: false })).toEqual({ ai: true, chat: true });
    expect(switchedOff({ ai: true }, {})).toEqual({ ai: true, chat: false });
  });

  it("says nothing when nothing went off", () => {
    expect(switchedOff(all, all)).toEqual({ ai: false, chat: false });
    expect(switchedOff({}, all)).toEqual({ ai: false, chat: false });
    expect(switchedOff({ "ai-chat": true }, {})).toEqual({ ai: false, chat: false });
  });
});
