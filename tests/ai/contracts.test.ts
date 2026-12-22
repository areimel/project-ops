import { describe, expect, it } from "vitest";
import { CHAT_LIMITS, titleFromText } from "../../shared/ai/chat";
import { NEWS_AGENT_LIMITS, healAssessment } from "../../shared/ai/newsAgent";
import { localDayKey } from "../../shared/projects/record";
import { AI_REQUEST_LIMITS, AI_REQUEST_MESSAGES, healAiTextRequest, isAiRequestId } from "../../shared/ai/request";
import { healAiRoles, resolveProfileId } from "../../shared/ai/roles";

const A = "aaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbb";

describe("roles", () => {
  it("heals to known roles with record ids", () => {
    expect(healAiRoles({ chat: A, "news-triage": "x", other: B })).toEqual({ chat: A });
    expect(healAiRoles(null)).toEqual({});
  });

  it("resolves own, then default, then first", () => {
    expect(resolveProfileId("chat", { chat: B }, A, [A, B])).toBe(B);
    expect(resolveProfileId("chat", { chat: "cccccccccccccccc" }, B, [A, B])).toBe(B);
    expect(resolveProfileId("chat", {}, "cccccccccccccccc", [A, B])).toBe(A);
    expect(resolveProfileId("chat", {}, null, [])).toBeNull();
  });
});

describe("healAiTextRequest", () => {
  it("keeps only valid keys", () => {
    expect(healAiTextRequest({ prompt: "p", system: " ", profileId: A, role: "chat", maxOutputTokens: 5, x: 1 }))
      .toEqual({ prompt: "p", profileId: A, role: "chat", maxOutputTokens: 5 });
    expect(healAiTextRequest({ prompt: "p", profileId: "x", role: "x", maxOutputTokens: 0 })).toEqual({ prompt: "p" });
  });

  it("says why a request cannot run", () => {
    expect(healAiTextRequest({ prompt: "  " })).toBe(AI_REQUEST_MESSAGES.prompt);
    expect(healAiTextRequest("p")).toBe(AI_REQUEST_MESSAGES.prompt);
    expect(healAiTextRequest({ prompt: "p".repeat(AI_REQUEST_LIMITS.promptChars + 1) })).toBe(AI_REQUEST_MESSAGES.long);
    expect(healAiTextRequest({ prompt: "p", system: "s".repeat(AI_REQUEST_LIMITS.systemChars + 1) })).toBe(AI_REQUEST_MESSAGES.long);
  });

  it("checks a request id", () => {
    expect(isAiRequestId("abcd-1234")).toBe(true);
    for (const bad of ["short", "UPPERCASE1", "a".repeat(65), 12345678]) expect(isAiRequestId(bad)).toBe(false);
  });
});

describe("titleFromText", () => {
  it("makes one line and cuts at a word", () => {
    expect(titleFromText(" \n ")).toBe("New chat");
    expect(titleFromText("a\n b")).toBe("a b");
    const long = titleFromText("word ".repeat(40));
    expect(long.length).toBeLessThanOrEqual(CHAT_LIMITS.title);
    expect(long.endsWith("word…")).toBe(true);
  });
});

describe("news agent", () => {
  it("clamps an assessment and caps its text", () => {
    const out = healAssessment({ relevance: 140.4, importance: "alert", reason: "r".repeat(999), summary: "s" });
    expect(out).toMatchObject({ relevance: 100, importance: "alert", summary: "s" });
    expect(out!.reason.length).toBeLessThanOrEqual(NEWS_AGENT_LIMITS.reason);
    expect(healAssessment({ relevance: -3, importance: "noise" })?.relevance).toBe(0);
    expect(healAssessment({ relevance: "5", importance: "noise" })).toBeNull();
    expect(healAssessment({ relevance: 5, importance: "urgent" })).toBeNull();
  });

  it("names the local day", () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe("2026-01-05");
  });
});
