// SQL for the saved chats (`ai_conversations`, `ai_messages`). Takes a database handle, never imports electron.
import type { DatabaseSync } from "node:sqlite";
import { CHAT_LIMITS, titleFromText, type ChatMessageView, type ConversationDetail, type ConversationView } from "../../shared/ai/chat";
import { isObject, line } from "../../shared/collections/heal";
import { transaction } from "./sql/dbCore";

export interface NewChatMessage { id: string; role: "user" | "assistant"; parts: unknown[] }

const VIEW = `SELECT c.id, c.title, c.profile_id, c.created_at, c.updated_at,
  (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count FROM ai_conversations c`;

interface ConvRow { id: string; title: string; profile_id: string | null; created_at: number; updated_at: number; message_count: number }
interface MsgRow { id: string; role: ChatMessageView["role"]; parts: string; created_at: number }

const toView = (r: ConvRow): ConversationView => ({
  id: r.id, title: r.title, profileId: r.profile_id, createdAt: r.created_at, updatedAt: r.updated_at, messageCount: r.message_count,
});

/** null when the stored parts are not a JSON list. */
function toMessage(r: MsgRow): ChatMessageView | null {
  try {
    const parts: unknown = JSON.parse(r.parts);
    return Array.isArray(parts) ? { id: r.id, role: r.role, parts, createdAt: r.created_at } : null;
  } catch { return null; }
}

export function listConversationsIn(db: DatabaseSync): ConversationView[] {
  return (db.prepare(`${VIEW} ORDER BY c.updated_at DESC, c.rowid DESC`).all() as unknown as ConvRow[]).map(toView);
}

/** At the cap, the conversations used longest ago make room. */
export function createConversationIn(db: DatabaseSync, id: string, now: number): ConversationView {
  transaction(db, () => {
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM ai_conversations").get() as { n: number };
    if (n >= CHAT_LIMITS.conversations) {
      db.prepare("DELETE FROM ai_conversations WHERE id IN (SELECT id FROM ai_conversations ORDER BY updated_at, rowid LIMIT ?)")
        .run(n - CHAT_LIMITS.conversations + 1);
    }
    db.prepare("INSERT INTO ai_conversations (id, title, profile_id, created_at, updated_at) VALUES (?, '', NULL, ?, ?)").run(id, now, now);
  });
  return { id, title: "", profileId: null, createdAt: now, updatedAt: now, messageCount: 0 };
}

export function getConversationIn(db: DatabaseSync, id: string): ConversationDetail | null {
  const row = db.prepare(`${VIEW} WHERE c.id = ?`).get(id) as unknown as ConvRow | undefined;
  if (row === undefined) return null;
  const rows = db.prepare("SELECT id, role, parts, created_at FROM ai_messages WHERE conversation_id = ? ORDER BY position").all(id) as unknown as MsgRow[];
  return { ...toView(row), messages: rows.map(toMessage).filter((m): m is ChatMessageView => m !== null) };
}

/** A rename is not activity: the list order stays. */
export function renameConversationIn(db: DatabaseSync, id: string, title: string): void {
  db.prepare("UPDATE ai_conversations SET title = ? WHERE id = ?").run(line(title, CHAT_LIMITS.title), id);
}

export function removeConversationIn(db: DatabaseSync, id: string): void {
  db.prepare("DELETE FROM ai_conversations WHERE id = ?").run(id);
}

const firstQuestion = (messages: readonly NewChatMessage[]): string =>
  (messages.find((m) => m.role === "user")?.parts ?? [])
    .map((p) => (isObject(p) && p.type === "text" && typeof p.text === "string" ? p.text : ""))
    .join(" ").trim();

/** The rows to write: unusable, repeated and oversized messages are skipped, then only the newest are kept. */
function storable(messages: readonly NewChatMessage[]): { id: string; role: string; json: string }[] {
  const seen = new Set<string>();
  const out: { id: string; role: string; json: string }[] = [];
  for (const m of messages) {
    if (typeof m.id !== "string" || m.id.length < 1 || m.id.length > 64 || seen.has(m.id)) continue;
    if ((m.role !== "user" && m.role !== "assistant") || !Array.isArray(m.parts)) continue;
    const json = JSON.stringify(m.parts);
    if (Buffer.byteLength(json) > CHAT_LIMITS.messageBytes) continue;
    seen.add(m.id);
    out.push({ id: m.id, role: m.role, json });
  }
  return out.slice(-CHAT_LIMITS.messages);
}

/** The conversation's messages become this list, in one transaction. False (nothing written) when it is gone. */
export function saveMessagesIn(
  db: DatabaseSync, conversationId: string, messages: readonly NewChatMessage[], profileId: string | null, now: number,
): boolean {
  return transaction(db, () => {
    const conv = db.prepare("SELECT title FROM ai_conversations WHERE id = ?").get(conversationId) as { title: string } | undefined;
    if (conv === undefined) return false;
    const old = db.prepare("SELECT id, created_at FROM ai_messages WHERE conversation_id = ?").all(conversationId) as { id: string; created_at: number }[];
    const createdAt = new Map(old.map((r) => [r.id, r.created_at]));
    db.prepare("DELETE FROM ai_messages WHERE conversation_id = ?").run(conversationId);
    const ins = db.prepare("INSERT INTO ai_messages (id, conversation_id, position, role, parts, created_at) VALUES (?, ?, ?, ?, ?, ?)");
    storable(messages).forEach((m, i) => ins.run(m.id, conversationId, i, m.role, m.json, createdAt.get(m.id) ?? now));
    const question = conv.title === "" ? firstQuestion(messages) : "";
    const title = question === "" ? conv.title : titleFromText(question);
    db.prepare("UPDATE ai_conversations SET title = ?, profile_id = ?, updated_at = ? WHERE id = ?").run(title, profileId, now, conversationId);
    return true;
  });
}

/** A message id is unique within its conversation; across them the most recently used conversation wins. */
export function findMessageIn(db: DatabaseSync, messageId: string): { conversationId: string; message: ChatMessageView } | null {
  const row = db.prepare(
    `SELECT m.conversation_id, m.id, m.role, m.parts, m.created_at FROM ai_messages m
     JOIN ai_conversations c ON c.id = m.conversation_id WHERE m.id = ? ORDER BY c.updated_at DESC LIMIT 1`,
  ).get(messageId) as unknown as (MsgRow & { conversation_id: string }) | undefined;
  if (row === undefined) return null;
  const message = toMessage(row);
  return message === null ? null : { conversationId: row.conversation_id, message };
}

export function clearConversationsIn(db: DatabaseSync): void {
  db.prepare("DELETE FROM ai_conversations").run();   // messages cascade
}
