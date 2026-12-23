import { useSyncExternalStore } from "react";
import type { ConversationDetail, ConversationView } from "../../shared/ai/chat";
import { createPushStore } from "./pushStore";

const store = createPushStore<ConversationView[]>({
  load: () => window.app.invoke("ai:conversations"),
  subscribe: (onPush) => window.app.on("ai:conversations-changed", onPush),
  initial: [],
});

export const chatApi = {
  create: (): Promise<ConversationView> => window.app.invoke("ai:conversation-create"),
  get: (id: string): Promise<ConversationDetail | null> => window.app.invoke("ai:conversation-get", id),
  rename: (id: string, title: string): Promise<void> => window.app.invoke("ai:conversation-rename", id, title),
  remove: (id: string): Promise<void> => window.app.invoke("ai:conversation-remove", id),
  /** The index-th https link of a stored assistant message opens in the browser. */
  openLink: (messageId: string, index: number): Promise<void> => window.app.invoke("ai:chat-open-link", messageId, index),
};

/** The saved conversations, newest first; the list changes only when main pushes `ai:conversations-changed`. */
export function useConversations(): { conversations: ConversationView[]; status: "loading" | "ready" | "error"; error: string | null } {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { conversations: snap.value, status: snap.status, error: snap.error };
}
