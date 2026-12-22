import { describe, expect, it } from "vitest";
import { createStreamSlots, makeRequestId, pluginAiRequest, streamAction } from "../../renderer/plugins/aiBridgeModel";
import { AI_REQUEST_LIMITS, AI_REQUEST_MESSAGES, isAiRequestId } from "../../shared/ai/request";

describe("makeRequestId", () => {
  it("gives ids main accepts, a new one each time", () => {
    expect(isAiRequestId(makeRequestId())).toBe(true);
    expect(makeRequestId()).not.toBe(makeRequestId());
    expect(makeRequestId(() => "abc-123")).toBe("plugin-abc-123");
  });
});

describe("pluginAiRequest", () => {
  it("asks as the plugins role and drops keys a plugin may not set", () => {
    expect(pluginAiRequest({ prompt: "hi", role: "chat", profileId: "1".repeat(16) })).toEqual({ prompt: "hi", role: "plugins" });
  });

  it("passes the optional values on", () => {
    expect(pluginAiRequest({ prompt: "hi", system: "s", profile: "a".repeat(16), maxOutputTokens: 5 }))
      .toEqual({ prompt: "hi", role: "plugins", system: "s", profileId: "a".repeat(16), maxOutputTokens: 5 });
  });

  it("refuses what it cannot send", () => {
    for (const bad of [undefined, null, "hi", {}, { prompt: "  " }, { prompt: 3 }]) {
      expect(() => pluginAiRequest(bad)).toThrow(AI_REQUEST_MESSAGES.prompt);
    }
    expect(() => pluginAiRequest({ prompt: "x".repeat(AI_REQUEST_LIMITS.promptChars + 1) })).toThrow(AI_REQUEST_MESSAGES.long);
    expect(() => pluginAiRequest({ prompt: "x", system: "x".repeat(AI_REQUEST_LIMITS.systemChars + 1) })).toThrow(AI_REQUEST_MESSAGES.long);
    expect(() => pluginAiRequest({ prompt: "x", system: 1 })).toThrow("system");
    expect(() => pluginAiRequest({ prompt: "x", profile: "Fake" })).toThrow("profile");
    for (const n of [0, 1.5, "3", AI_REQUEST_LIMITS.maxOutputTokens + 1]) {
      expect(() => pluginAiRequest({ prompt: "x", maxOutputTokens: n })).toThrow("maxOutputTokens");
    }
  });
});

describe("streamAction", () => {
  const requestId = "plugin-abcdefgh";

  it("ignores another stream's events", () => {
    expect(streamAction(requestId, "", { requestId: "other-stream", kind: "end" })).toEqual({ kind: "ignore" });
  });

  it("gathers the text and ends with all of it", () => {
    expect(streamAction(requestId, "ab", { requestId, kind: "delta", text: "c" })).toEqual({ kind: "delta", delta: "c", text: "abc" });
    expect(streamAction(requestId, "abc", { requestId, kind: "end" })).toEqual({ kind: "done", text: "abc" });
    expect(streamAction(requestId, "abc", { requestId, kind: "error", message: "no" })).toEqual({ kind: "fail", message: "no" });
  });
});

describe("createStreamSlots", () => {
  it("allows two, and a freed slot is free once", () => {
    const slots = createStreamSlots();
    const a = slots.take();
    const b = slots.take();
    expect(a && b).toBeTruthy();
    expect(slots.take()).toBeNull();
    a?.();
    a?.();
    expect(slots.take()).not.toBeNull();
    expect(slots.take()).toBeNull();
  });
});
