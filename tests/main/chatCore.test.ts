import { describe, expect, it } from "vitest";
import {
  CHAT_MESSAGES, chatInstructions, checkTurn, linkAt, openableLink, storedAnswer, turnChannel,
} from "../../electron/features/ai/modules/chat/chatCore";
import { CHAT_LIMITS } from "../../shared/ai/chat";
import type { AiChatEvent } from "../../shared/ai/request";

const text = (t: string) => ({ type: "text", text: t });
const user = (id: string, t = "hi") => ({ id, role: "user", parts: [text(t)] });
const bot = (id: string, parts: unknown[]) => ({ id, role: "assistant", parts });

describe("chatInstructions", () => {
  it("names the app and the day and says it is read-only", () => {
    const s = chatInstructions({ today: "2026-12-22", appName: "Project Ops" });
    expect(s).toContain("inside Project Ops");
    expect(s).toContain("Today is 2026-12-22");
    expect(s).toContain("read-only");
    expect(s.length).toBeLessThan(1200);
  });
});

describe("checkTurn", () => {
  it("takes a conversation and drops an empty assistant message", () => {
    expect(checkTurn([user("a"), bot("b", []), user("c")])).toEqual([user("a"), user("c")]);
  });

  it.each([
    ["not a list", {}, CHAT_MESSAGES.shape],
    ["nothing", [], CHAT_MESSAGES.empty],
    ["a system message", [{ id: "a", role: "system", parts: [text("x")] }], CHAT_MESSAGES.shape],
    ["a file", [{ id: "a", role: "user", parts: [{ type: "file", url: "https://e.com" }] }], CHAT_MESSAGES.file],
    ["a file in an answer", [user("a"), bot("b", [{ type: "reasoning-file" }]), user("c")], CHAT_MESSAGES.file],
    ["a tool part from the user", [{ id: "a", role: "user", parts: [{ type: "tool-x" }] }], CHAT_MESSAGES.shape],
    ["a bad id", [user("a b")], CHAT_MESSAGES.shape],
    ["a repeated id", [user("a"), user("a")], CHAT_MESSAGES.shape],
    ["an answer last", [user("a"), bot("b", [text("x")])], CHAT_MESSAGES.empty],
    ["a blank question", [user("a", "  ")], CHAT_MESSAGES.empty],
    ["too many", Array.from({ length: CHAT_LIMITS.messages + 1 }, (_, i) => user(`m${i}`)), CHAT_MESSAGES.long],
    ["too large in all", [user("a", "x".repeat(CHAT_LIMITS.turnBytes))], CHAT_MESSAGES.long],
    ["one too large", [user("a", "x".repeat(CHAT_LIMITS.messageBytes))], CHAT_MESSAGES.turn],
  ])("refuses %s", (_name, raw, message) => {
    expect(checkTurn(raw)).toBe(message);
  });
});

describe("storedAnswer", () => {
  const done = { type: "tool-list_projects", toolCallId: "1", state: "output-available", input: {}, output: { n: 1 } };
  const pending = { ...done, toolCallId: "2", state: "input-available" };

  it("leaves out a call with no result", () => {
    expect(storedAnswer(bot("b", [pending, done, text("ok")]), false)?.parts).toEqual([done, text("ok")]);
  });

  it("does not store a part as still arriving", () => {
    expect(storedAnswer(bot("b", [{ ...text("half"), state: "streaming" }]), true)?.parts).toEqual([{ ...text("half"), state: "done" }]);
  });

  it("keeps a stopped answer only with text", () => {
    expect(storedAnswer(bot("b", [done]), true)).toBeNull();
    expect(storedAnswer(bot("b", [done]), false)).not.toBeNull();
    expect(storedAnswer(bot("b", [text("half")]), true)).not.toBeNull();
    expect(storedAnswer(bot("b", [{ type: "step-start" }]), false)).toBeNull();
    expect(storedAnswer(bot("", [text("x")]), false)).toBeNull();
  });

  it("cuts an oversized answer to fit a row", () => {
    const big = "x".repeat(CHAT_LIMITS.messageBytes);
    const size = (p: unknown) => JSON.stringify(p).length;
    const blob = storedAnswer(bot("b", [{ ...text("a"), providerMetadata: { p: { big } } }]), false);
    expect(blob?.parts).toEqual([text("a")]);
    expect(size(storedAnswer(bot("b", [{ ...done, output: big }, text("a")]), false)?.parts)).toBeLessThan(200);
    expect(size(storedAnswer(bot("b", [text(big)]), false)?.parts)).toBeLessThan(CHAT_LIMITS.messageBytes);
  });
});

describe("linkAt", () => {
  it("counts across text parts and skips reasoning", () => {
    const parts = [{ type: "reasoning", text: "https://no.com" }, text("https://a.com"), { type: "step-start" }, text("https://b.com")];
    expect(linkAt(parts, 1)).toBe("https://b.com");
    expect(linkAt(parts, 2)).toBeNull();
  });
});

describe("turnChannel", () => {
  const run = (act: (c: ReturnType<typeof turnChannel>) => void) => {
    const events: AiChatEvent[] = [];
    act(turnChannel("r", (e) => events.push(e)));
    return events;
  };

  it("closes exactly once and drops what follows", () => {
    expect(run((c) => { c.chunk({ type: "start" }); c.close(false, null); c.close(false, "x"); c.chunk({ type: "late" }); }))
      .toEqual([{ requestId: "r", kind: "chunk", chunk: { type: "start" } }, { requestId: "r", kind: "end" }]);
  });

  it("turns an error chunk into the closing event, the given failure winning", () => {
    const chunk = { type: "error", errorText: "from the chunk" };
    expect(run((c) => { c.chunk(chunk); c.close(false, null); })).toEqual([{ requestId: "r", kind: "error", message: "from the chunk" }]);
    expect(run((c) => { c.chunk(chunk); c.close(false, "owner text"); })).toEqual([{ requestId: "r", kind: "error", message: "owner text" }]);
  });

  it("ends, not errors, when stopped", () => {
    expect(run((c) => c.close(true, "x"))).toEqual([{ requestId: "r", kind: "end" }]);
  });
});

describe("openableLink", () => {
  const parts = [text(`[a](https://u:p@example.com/) [b](https://example.com/ok) [c](https://example.com/${"x".repeat(2100)})`)];

  it("refuses credentials and over-long addresses and keeps every link's number", () => {
    expect(openableLink(parts, 0)).toBeNull();
    expect(linkAt(parts, 0)).not.toBeNull();
    expect(openableLink(parts, 1)).toBe("https://example.com/ok");
    expect(openableLink(parts, 2)).toBeNull();
    expect(openableLink(parts, 3)).toBeNull();
  });
});
