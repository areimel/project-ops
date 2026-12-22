import { useCallback, useEffect, useRef, useState } from "react";
import { useAttempt } from "../../hooks/useAttempt";
import { chatApi, useConversations } from "../../hooks/useAiChat";
import { useNow } from "../../hooks/useNow";
import { useCommandHandlers, useShell, useTitleInfo } from "../../shell/ShellContext";
import { plural } from "../../utils/plural";
import { toUiMessages } from "./chatModel";
import { ChatPane } from "./ChatPane";
import { currentSession, makeSession, replaceSession, type ChatSession } from "./chatSession";
import { ConversationList } from "./ConversationList";
import { CHAT_APP_ID } from "./index";
import "./tailwind.css";

/** The Chat screen: the saved conversations beside the thread on show. */
export default function ChatApp() {
  const { conversations, status, error } = useConversations();
  const { route, confirm } = useShell();
  const attempt = useAttempt();
  const now = useNow([conversations]);
  const [session, setSession] = useState<ChatSession>(currentSession);
  const [, setSaved] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const latest = useRef(0);   // the latest request to show a conversation wins
  const listed = useRef(new Set<string>());

  useTitleInfo({ count: status === "ready" ? plural(conversations.length, "conversation", "conversations") : undefined });

  const show = useCallback((next: ChatSession) => {
    setSession(replaceSession(next));
    setLoading(false);
    setListOpen(false);
  }, []);

  const newChat = () => {
    latest.current++;
    show(makeSession(null, [], session.profileId, true));
  };

  const open = async (id: string) => {
    const mine = ++latest.current;
    if (id === currentSession().conversationId) { setSession(currentSession()); setLoading(false); setListOpen(false); return; }
    void currentSession().chat.stop();
    setLoading(true);
    setListOpen(false);
    await attempt(async () => {
      const detail = await chatApi.get(id);
      if (mine !== latest.current) return;
      show(detail ? makeSession(detail.id, toUiMessages(detail), session.profileId) : makeSession(null, [], session.profileId));
    });
    if (mine === latest.current) setLoading(false);
  };

  // project-ops://open/chat/<id>; an unknown id shows a new chat. A new route object per navigation.
  useEffect(() => {
    if (route.view === "app" && route.appId === CHAT_APP_ID && route.recordId) void open(route.recordId);
  }, [route]);

  // A conversation that leaves the list (reset, import, the limit) takes its thread with it.
  useEffect(() => {
    if (status !== "ready") return;
    const ids = new Set(conversations.map((c) => c.id));
    const id = session.conversationId;
    if (id && !ids.has(id) && listed.current.has(id)) newChat();
    listed.current = ids;
  }, [conversations, status]);

  const remove = async (id: string, title: string) => {
    const ok = await confirm({ title: "Remove this conversation?", body: `"${title}" is deleted. It cannot be undone.`, confirmLabel: "Remove", danger: true });
    if (!ok) return;
    if (id === session.conversationId) newChat();
    void attempt(() => chatApi.remove(id));
  };

  useCommandHandlers({ "chat.new": newChat });

  return (
    <div className={`app-root chat${listOpen ? " is-list-open" : ""}`}
      onKeyDown={(e) => { if (e.key === "Escape") setListOpen(false); }}>
      <ConversationList conversations={conversations} status={status} error={error} activeId={session.conversationId} now={now}
        onNew={newChat} onOpen={(id) => void open(id)} onRemove={(id, title) => void remove(id, title)}
        onRename={(id, title) => void attempt(() => chatApi.rename(id, title))} />
      <ChatPane key={session.key} session={session} loading={loading} listOpen={listOpen}
        title={conversations.find((c) => c.id === session.conversationId)?.title ?? "New chat"}
        onToggleList={() => setListOpen((v) => !v)} onSaved={() => setSaved((n) => n + 1)} />
    </div>
  );
}
