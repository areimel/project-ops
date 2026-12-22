// One conversation: the SDK's chat state wired to the thread and the composer. Keyed by the session.
import { useChat } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { IconButton } from "../../components/common/IconButton";
import { Spinner } from "../../components/common/Spinner";
import { useAiProfiles } from "../../hooks/useAi";
import { chatApi } from "../../hooks/useAiChat";
import { useAttempt } from "../../hooks/useAttempt";
import { useSettings } from "../../hooks/useSettings";
import { useCommandHandlers, useShell } from "../../shell/ShellContext";
import { ChatComposer } from "./ChatComposer";
import { answerAnnouncement, answeringProfile, canSend, isBusy, paneState, profileOptions, SUGGESTIONS } from "./chatModel";
import { currentSession, type ChatSession } from "./chatSession";
import { ChatThread } from "./ChatThread";
import { Suggestion, Suggestions } from "./elements/suggestion";

interface Props {
  session: ChatSession;
  loading: boolean;
  title: string;
  listOpen: boolean;
  onToggleList(): void;
  /** The session has just been given a saved conversation. */
  onSaved(): void;
}

export function ChatPane({ session, loading, title, listOpen, onToggleList, onSaved }: Props) {
  const { messages, status, error, sendMessage, regenerate, stop } = useChat({ chat: session.chat, throttle: 50 });
  const { profiles, status: profileStatus } = useAiProfiles();
  const [{ aiRoles, aiDefaultProfile }] = useSettings();
  const { navigate } = useShell();
  const attempt = useAttempt();
  const [draft, setDraft] = useState("");
  const [choice, setChoice] = useState(session.profileId);
  const field = useRef<HTMLTextAreaElement>(null);
  const creating = useRef(false);

  const profile = answeringProfile(profiles, choice, aiRoles, aiDefaultProfile);
  const state = paneState({ loading, profilesReady: profileStatus !== "loading", profileCount: profiles.length, messageCount: messages.length });
  const busy = isBusy(status);

  const [announcement, setAnnouncement] = useState("");
  const before = useRef(status);
  useEffect(() => {
    const was = before.current;
    before.current = status;
    setAnnouncement((said) => answerAnnouncement(was, status, said));
  }, [status]);

  const send = async (text: string) => {
    if (creating.current || !canSend(text, profile, status)) return;
    setDraft("");
    field.current?.focus();   // the Send button, or the clicked suggestion, is about to go
    if (!session.conversationId) {
      creating.current = true;
      let id = "";
      const ok = await attempt(async () => { id = (await chatApi.create()).id; });
      creating.current = false;
      if (!ok) { setDraft(text); return; }
      // The owner moved on while it was being made: leave nothing empty behind.
      if (currentSession() !== session) { void attempt(() => chatApi.remove(id)); return; }
      session.conversationId = id;
      onSaved();
    }
    void sendMessage({ text });
  };

  useCommandHandlers({
    "chat.focus": () => field.current?.focus(),
    ...(busy ? { "chat.stop": () => void stop() } : {}),
  });

  return (
    <section className="chat-root chat-pane" aria-label="Chat">
      <header className="chat-pane-head">
        <IconButton className="chat-list-toggle" icon="layout-sidebar-left" label={listOpen ? "Hide conversations" : "Show conversations"}
          aria-expanded={listOpen} aria-controls="chat-list" onClick={onToggleList} />
        <h1 className="chat-pane-title" title={title}>{title}</h1>
      </header>
      {state === "thread" ? (
        <ChatThread messages={messages} status={status} error={error?.message ?? null}
          onRetry={() => void regenerate()}
          onOpenLink={(messageId, index) => void attempt(() => chatApi.openLink(messageId, index))} />
      ) : (
        <div className="chat-pane-blank scroll-area">
          {state === "loading" && <Spinner label="Loading the conversation" />}
          {state === "setup" && (
            <EmptyState icon="chat" title="Set up a model"
              body="Chat needs an AI profile: a model on your own machine, or a hosted one with your API key."
              action={<Button icon="sliders" onClick={() => navigate({ type: "settings", page: "ai" })}>Open AI settings</Button>} />
          )}
          {state === "empty" && (
            <EmptyState icon="chat" title="Ask about your work"
              body="The assistant can look up your projects, tasks, news and services."
              action={
                <Suggestions className="justify-center">
                  {SUGGESTIONS.map((s) => <Suggestion key={s} suggestion={s} onClick={(t) => void send(t)} />)}
                </Suggestions>
              } />
          )}
        </div>
      )}
      {state !== "setup" && state !== "loading" && (
        <ChatComposer ref={field} autoFocus={session.focusOnMount} value={draft} onChange={setDraft} status={status}
          profile={profile} options={profileOptions(profiles, aiRoles, aiDefaultProfile)}
          choice={choice !== null && profiles.some((p) => p.id === choice) ? choice : ""}
          onChoice={(id) => { session.profileId = id || null; setChoice(session.profileId); }}
          onSend={(text) => void send(text)} onStop={() => { field.current?.focus(); void stop(); }} />
      )}
      <p className="visually-hidden" role="status">{announcement}</p>
    </section>
  );
}
