// The chat on show. It lives outside React so that leaving the screen and coming back keeps the thread, and an
// answer that is streaming goes on. Another conversation replaces it, and stops it first.
import { Chat } from "@ai-sdk/react";
import type { UIMessage } from "ai/ui";
import { IpcChatTransport } from "./ipcTransport";

export interface ChatSession {
  key: number;
  conversationId: string | null;   // null until the first message is sent
  profileId: string | null;        // the picker's choice; null = by role
  focusOnMount: boolean;
  listed: boolean;                 // the conversation has been seen in the saved list; kept here, the screen unmounts
  chat: Chat<UIMessage>;
}

let count = 0;
let current: ChatSession | null = null;

export function makeSession(
  conversationId: string | null, messages: UIMessage[] = [], profileId: string | null = null, focusOnMount = false,
): ChatSession {
  const session = { key: ++count, conversationId, profileId, focusOnMount, listed: false } as ChatSession;
  session.chat = new Chat<UIMessage>({
    messages,
    transport: new IpcChatTransport({ conversationId: () => session.conversationId, profileId: () => session.profileId }),
  });
  return session;
}

export const currentSession = (): ChatSession => (current ??= makeSession(null));

/** Stops the session on show and puts `next` in its place. */
export function replaceSession(next: ChatSession): ChatSession {
  if (current && current !== next) void current.chat.stop();
  current = next;
  return next;
}
