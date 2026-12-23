// Saved chat conversations (the Chat screen). Main keeps them in ai_conversations and ai_messages; they are plain,
// unencrypted text, never exported, and reset clears them. A message's `parts` are AI SDK UIMessage parts as JSON.
export const CHAT_LIMITS = { conversations: 200, messages: 400, title: 80, messageBytes: 400_000, turnBytes: 2_000_000 } as const;

export interface ConversationView {
  id: string;                 // 16 hex
  title: string;              // from the first question; the owner may rename it
  profileId: string | null;   // the profile the last turn used; null = by role
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

export interface ChatMessageView {
  id: string;                 // the UIMessage id
  role: "user" | "assistant";
  parts: unknown[];
  createdAt: number;
}

export interface ConversationDetail extends ConversationView { messages: ChatMessageView[] }

/** A title from the first question: one line, cut at a word. */
export function titleFromText(text: string): string {
  const one = text.replace(/\s+/g, " ").trim();
  if (one === "") return "New chat";
  if (one.length <= CHAT_LIMITS.title) return one;
  const cut = one.slice(0, CHAT_LIMITS.title - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > 40 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
