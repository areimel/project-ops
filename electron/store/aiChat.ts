// The saved chats over the app database (SQL in aiChatCore.ts). Main only: plain text, never exported, reset clears
// them. On a newer database reads are empty and nothing is written.
import { randomBytes } from "node:crypto";
import type { ChatMessageView, ConversationDetail, ConversationView } from "../../shared/ai/chat";
import { getDb, isDbNewer } from "./db";
import {
  clearConversationsIn, createConversationIn, findMessageIn, getConversationIn, listConversationsIn, removeConversationIn,
  renameConversationIn, saveMessagesIn, type NewChatMessage,
} from "./aiChatCore";

export type { NewChatMessage };

export const NEWER_CHATS_MESSAGE =
  "Your data was saved by a newer version of Project Ops, so chats cannot be changed. Update the app first.";

const writable = (): void => { if (isDbNewer()) throw new Error(NEWER_CHATS_MESSAGE); };

export const listConversations = (): ConversationView[] => (isDbNewer() ? [] : listConversationsIn(getDb()));
export const getConversation = (id: string): ConversationDetail | null => (isDbNewer() ? null : getConversationIn(getDb(), id));
export const findMessage = (messageId: string): { conversationId: string; message: ChatMessageView } | null =>
  isDbNewer() ? null : findMessageIn(getDb(), messageId);

export function createConversation(): ConversationView {
  writable();
  return createConversationIn(getDb(), randomBytes(8).toString("hex"), Date.now());
}

export function renameConversation(id: string, title: string): void {
  writable();
  renameConversationIn(getDb(), id, title);
}

export function removeConversation(id: string): void {
  writable();
  removeConversationIn(getDb(), id);
}

/** False when the conversation no longer exists (or the file is newer): nothing was written. */
export function saveMessages(conversationId: string, messages: readonly NewChatMessage[], profileId: string | null): boolean {
  if (isDbNewer()) return false;
  return saveMessagesIn(getDb(), conversationId, messages, profileId, Date.now());
}

export function clearConversations(): void {
  if (isDbNewer()) return;
  clearConversationsIn(getDb());
}
