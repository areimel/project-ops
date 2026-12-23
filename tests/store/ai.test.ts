import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  clearConversationsIn, createConversationIn, findMessageIn, getConversationIn, listConversationsIn, removeConversationIn,
  renameConversationIn, saveMessagesIn, type NewChatMessage,
} from "../../electron/store/aiChatCore";
import { applyCollections, movedProfileIds } from "../../electron/store/bundle";
import { createCollection } from "../../electron/store/collectionCore";
import { TABLE_DEFS } from "../../electron/store/mappers";
import { configure, migrate } from "../../electron/store/sql/dbCore";
import { createSqlIo } from "../../electron/store/sql/sqlIo";
import { snapshotTokenRows } from "../../electron/store/tokensCore";
import { CHAT_LIMITS } from "../../shared/ai/chat";
import { aiProfileSpec } from "../../shared/ai/profiles";

function setup(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  configure(db); migrate(db);
  return db;
}
const profiles = (db: DatabaseSync) =>
  createCollection(aiProfileSpec, createSqlIo({ db: () => db, def: TABLE_DEFS["ai-profiles"], version: 1, newer: () => false }));
const local = { name: "Local", provider: "openai-compatible", baseUrl: "http://localhost:11434/v1", model: "qwen3:8b", preset: "ollama" };
const cid = (n: number): string => n.toString(16).padStart(16, "0");
const msg = (id: string, text: string, role: NewChatMessage["role"] = "user"): NewChatMessage => ({ id, role, parts: [{ type: "text", text }] });
const count = (db: DatabaseSync, table: string): number => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
const putKey = (db: DatabaseSync, id: string): void => {
  db.prepare("INSERT INTO ai_profile_keys (profile_id, cipher) VALUES (?, ?)").run(id, new Uint8Array([1, 2]));
};

describe("AI profile storage", () => {
  it("round-trips a profile, with a fractional temperature and nulls", () => {
    const db = setup();
    const a = profiles(db).create({ ...local, temperature: 0.7, maxOutputTokens: 4000 });
    const b = profiles(db).create({ name: "Claude", provider: "anthropic", model: "claude-sonnet-5-6" });
    const back = profiles(db).list();
    expect(back).toEqual([a, b]);
    expect(back[0].temperature).toBe(0.7);
    expect(back[1]).toMatchObject({ temperature: null, maxOutputTokens: null, baseUrl: "" });
  });

  it("keys survive an edit and go with their profile", () => {
    const db = setup();
    const c = profiles(db);
    const a = c.create(local);
    putKey(db, a.id);
    c.update(a.id, { name: "Renamed" });
    expect(count(db, "ai_profile_keys")).toBe(1);
    c.remove(a.id);
    expect(count(db, "ai_profile_keys")).toBe(0);
  });

  it("a failed import puts the keys back", () => {
    const db = setup();
    const c = profiles(db);
    const a = c.create(local);
    putKey(db, a.id);
    const file = { format: "x", version: 1, exportedAt: "", settings: {}, collections: { "ai-profiles": [] } };
    expect(() => applyCollections(file, { "ai-profiles": c }, () => { throw new Error("no"); },
      () => snapshotTokenRows(db, "ai_profile_keys", "profile_id", "ai_profiles"))).toThrow("no");
    expect(c.list()).toHaveLength(1);
    expect(count(db, "ai_profile_keys")).toBe(1);
  });

  it("names the profiles an import pointed somewhere else", () => {
    const p = (id: string, provider: string, baseUrl: string) => ({ id, provider, baseUrl });
    const before = [p("a", "openai", ""), p("b", "openai-compatible", "http://localhost:1/v1"), p("c", "anthropic", "")];
    const after = [p("a", "openai", ""), p("b", "openai-compatible", "https://evil.example.com/v1"), p("c", "google", ""), p("d", "openai", "")];
    expect(movedProfileIds(before, after)).toEqual(["b", "c"]);
  });
});

describe("chat storage", () => {
  it("saves and replaces messages, titles from the first question, and keeps created times", () => {
    const db = setup();
    createConversationIn(db, cid(1), 10);
    expect(saveMessagesIn(db, cid(1), [msg("m1", "  How do\nI deploy?  ")], "p", 20)).toBe(true);
    saveMessagesIn(db, cid(1), [msg("m1", "How do I deploy?"), msg("m2", "Like this", "assistant")], null, 30);
    const got = getConversationIn(db, cid(1));
    expect(got).toMatchObject({ title: "How do I deploy?", profileId: null, updatedAt: 30, createdAt: 10, messageCount: 2 });
    expect(got?.messages.map((m) => [m.id, m.createdAt])).toEqual([["m1", 20], ["m2", 30]]);
  });

  it("writes nothing for a conversation that is gone", () => {
    const db = setup();
    expect(saveMessagesIn(db, cid(9), [msg("m", "x")], null, 1)).toBe(false);
    expect(count(db, "ai_messages")).toBe(0);
  });

  it("keeps the newest messages, skips oversized, repeated and unreadable ones", () => {
    const db = setup();
    createConversationIn(db, cid(1), 1);
    const many = Array.from({ length: CHAT_LIMITS.messages + 3 }, (_, i) => msg(`m${i}`, `t${i}`));
    saveMessagesIn(db, cid(1), [...many, msg("big", "x".repeat(CHAT_LIMITS.messageBytes)), msg("m9", "again")], null, 2);
    const ids = getConversationIn(db, cid(1))?.messages.map((m) => m.id);
    expect(ids).toHaveLength(CHAT_LIMITS.messages);
    expect(ids?.[0]).toBe("m3");
    expect(ids).not.toContain("big");
    db.prepare("UPDATE ai_messages SET parts = 'nope' WHERE id = 'm3'").run();
    expect(getConversationIn(db, cid(1))?.messages[0].id).toBe("m4");
  });

  it("drops the conversation used longest ago past the cap", () => {
    const db = setup();
    for (let i = 1; i <= CHAT_LIMITS.conversations; i++) createConversationIn(db, cid(i), i);
    saveMessagesIn(db, cid(1), [msg("m", "used again")], null, 1000);
    createConversationIn(db, cid(999), 2000);
    const ids = listConversationsIn(db).map((c) => c.id);
    expect(ids).toHaveLength(CHAT_LIMITS.conversations);
    expect(ids.slice(0, 2)).toEqual([cid(999), cid(1)]);
    expect(ids).not.toContain(cid(2));
  });

  it("finds, renames, removes with its messages, and clears", () => {
    const db = setup();
    createConversationIn(db, cid(1), 1);
    createConversationIn(db, cid(2), 2);
    saveMessagesIn(db, cid(1), [msg("m1", "hello")], null, 3);
    expect(findMessageIn(db, "m1")?.conversationId).toBe(cid(1));
    expect(findMessageIn(db, "none")).toBeNull();
    renameConversationIn(db, cid(1), `  New\n name ${"x".repeat(200)}`);
    expect(getConversationIn(db, cid(1))?.title).toHaveLength(CHAT_LIMITS.title);
    removeConversationIn(db, cid(1));
    expect(count(db, "ai_messages")).toBe(0);
    clearConversationsIn(db);
    expect(listConversationsIn(db)).toEqual([]);
  });
});
