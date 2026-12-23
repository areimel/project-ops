import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai/ui";
import type { ConversationView } from "../../shared/ai/chat";
import type { AiProfileView } from "../../shared/ai/profiles";
import {
  answeringProfile, canSend, conversationRows, hintText, paneState, profileOptions, showLoader, toolLabel,
  toolPartName, toUiMessages,
  answerAnnouncement, followList, openingChoice
} from "../../renderer/apps/chat/chatModel";

const profile = (id: string, name: string): AiProfileView => ({
  id, name, provider: "openai-compatible", preset: "", baseUrl: "http://x/v1", model: `${name}-model`,
  temperature: null, maxOutputTokens: null, hasKey: false,
});
const A = profile("a".repeat(16), "A");
const B = profile("b".repeat(16), "B");

const answer = (parts: unknown[]): UIMessage => ({ id: "m", role: "assistant", parts: parts as UIMessage["parts"] });

describe("paneState", () => {
  const base = { loading: false, profilesReady: true, profileCount: 1, messageCount: 0 };
  it("picks setup, empty, thread and loading", () => {
    expect(paneState(base)).toBe("empty");
    expect(paneState({ ...base, profileCount: 0 })).toBe("setup");
    expect(paneState({ ...base, profilesReady: false, profileCount: 0 })).toBe("loading");
    expect(paneState({ ...base, profileCount: 0, messageCount: 2 })).toBe("thread");
    expect(paneState({ ...base, loading: true, messageCount: 2 })).toBe("loading");
  });
});

describe("conversationRows", () => {
  const view = (id: string, updatedAt: number): ConversationView =>
    ({ id, title: id, profileId: null, createdAt: 0, updatedAt, messageCount: 2 });
  it("is newest first, with the active one marked and a relative time", () => {
    const rows = conversationRows([view("old", 0), view("new", 600_000)], "old", 660_000);
    expect(rows.map((r) => [r.id, r.when, r.active])).toEqual([["new", "1 min ago", false], ["old", "11 min ago", true]]);
  });
});

describe("tools", () => {
  it("labels by name and state", () => {
    expect(toolLabel("list_projects", "input-available")).toBe("Looking up projects");
    expect(toolLabel("list_projects", "output-available")).toBe("Looked up projects");
    expect(toolLabel("list_news", "output-error")).toBe("Could not look up the news");
    expect(toolLabel("new_tool", "output-available")).toBe("Looked up new tool");
  });
  it("reads the name of static and dynamic tool parts", () => {
    expect(toolPartName({ type: "tool-get_project" })).toBe("get_project");
    expect(toolPartName({ type: "dynamic-tool", toolName: "x" })).toBe("x");
    expect(toolPartName({ type: "text" })).toBeNull();
  });
});

describe("profiles", () => {
  it("answers with the pick, else the chat role, else the default, else the first", () => {
    expect(answeringProfile([A, B], B.id, {}, null)).toBe(B);
    expect(answeringProfile([A, B], null, { chat: B.id }, A.id)).toBe(B);
    expect(answeringProfile([A, B], "gone", {}, B.id)).toBe(B);
    expect(answeringProfile([A, B], null, {}, null)).toBe(A);
    expect(answeringProfile([], null, {}, null)).toBeNull();
  });
  it("offers by role first, naming the profile", () => {
    expect(profileOptions([A, B], { chat: B.id }, null).map((o) => o.label)).toEqual(["By role (B)", "A", "B"]);
    expect(profileOptions([], {}, null)).toEqual([{ value: "", label: "By role" }]);
  });
  it("says who answers", () => {
    expect(hintText(A)).toBe("Answers come from A (A-model). It can read your projects, tasks, news and services, and changes nothing.");
    expect(hintText(null)).toContain("Settings > AI");
  });
});

describe("canSend", () => {
  it("needs text, a profile and an idle chat", () => {
    expect(canSend("hi", A, "ready")).toBe(true);
    expect(canSend("hi", A, "error")).toBe(true);
    expect(canSend("  ", A, "ready")).toBe(false);
    expect(canSend("hi", null, "ready")).toBe(false);
    expect(canSend("hi", A, "streaming")).toBe(false);
    expect(canSend("hi", A, "submitted")).toBe(false);
  });
});

describe("showLoader", () => {
  it("waits only while nothing on screen is moving", () => {
    expect(showLoader("submitted", [])).toBe(true);
    expect(showLoader("ready", [])).toBe(false);
    expect(showLoader("streaming", [answer([{ type: "step-start" }])])).toBe(true);
    expect(showLoader("streaming", [answer([{ type: "text", text: "Hel", state: "streaming" }])])).toBe(false);
    expect(showLoader("streaming", [answer([{ type: "tool-list_tasks", state: "input-available" }])])).toBe(false);
    expect(showLoader("streaming", [answer([{ type: "tool-list_tasks", state: "output-available" }, { type: "step-start" }])])).toBe(true);
  });
});

describe("toUiMessages", () => {
  it("keeps the id, role and parts", () => {
    const parts = [{ type: "text", text: "hi" }];
    expect(toUiMessages({
      id: "c", title: "t", profileId: null, createdAt: 0, updatedAt: 0, messageCount: 1,
      messages: [{ id: "m1", role: "user", parts, createdAt: 0 }],
    })).toEqual([{ id: "m1", role: "user", parts }]);
  });
});

describe("a shown conversation", () => {
  it("starts with its own profile, a missing or new one by role", () => {
    expect(openingChoice({ profileId: "abc" })).toBe("abc");
    expect(openingChoice({ profileId: null })).toBeNull();
    expect(openingChoice(null)).toBeNull();
  });
  it("is gone only once it has been listed and then is not", () => {
    const ids = new Set(["a"]);
    expect(followList("a", false, ids)).toEqual({ gone: false, listed: true });
    expect(followList("a", true, new Set())).toEqual({ gone: true, listed: true });
    expect(followList("b", false, ids)).toEqual({ gone: false, listed: false });
    expect(followList(null, true, ids)).toEqual({ gone: false, listed: false });
  });
});

describe("answer announcement and stopped tools", () => {
  it("speaks once, when the answer ends", () => {
    expect(answerAnnouncement("ready", "submitted", "Answer ready")).toBe("");
    expect(answerAnnouncement("submitted", "streaming", "")).toBe("");
    expect(answerAnnouncement("streaming", "ready", "")).toBe("Answer ready");
    expect(answerAnnouncement("submitted", "error", "")).toBe("Answer failed");
    expect(answerAnnouncement("ready", "ready", "Answer ready")).toBe("Answer ready");
    expect(answerAnnouncement("ready", "ready", "")).toBe("");
  });
  it("words a stopped tool", () => {
    expect(toolLabel("list_projects", "stopped")).toBe("Stopped looking up projects");
  });
});
