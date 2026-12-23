import { useState } from "react";
import type { ConversationView } from "../../../shared/ai/chat";
import { CHAT_LIMITS } from "../../../shared/ai/chat";
import { Button } from "../../components/common/Button";
import { IconButton } from "../../components/common/IconButton";
import { SectionHead } from "../../components/common/SectionHead";
import { conversationRows } from "./chatModel";

interface Props {
  conversations: readonly ConversationView[];
  status: "loading" | "ready" | "error";
  error: string | null;
  activeId: string | null;
  now: number;
  onNew(): void;
  onOpen(id: string): void;
  onRename(id: string, title: string): void;
  onRemove(id: string, title: string): void;
}

/** The left column: "New chat", then the saved conversations, newest first. */
export function ConversationList({ conversations, status, error, activeId, now, onNew, onOpen, onRename, onRemove }: Props) {
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const rows = conversationRows(conversations, activeId, now);

  const commit = () => {
    if (!renaming) return;
    const title = renaming.title.trim();
    if (title && title !== conversations.find((c) => c.id === renaming.id)?.title) onRename(renaming.id, title);
    setRenaming(null);
  };

  return (
    <nav className="chat-list" id="chat-list" aria-label="Conversations">
      <div className="chat-list-head">
        <Button icon="plus" onClick={onNew}>New chat</Button>
        <SectionHead title="Conversations" />
      </div>
      <div className="chat-list-scroll scroll-area">
        {status === "error" && <p className="hint">{error}</p>}
        {status === "ready" && rows.length === 0 && <p className="hint">Conversations you start are kept here.</p>}
        <ul>
          {rows.map((row) => (
            <li key={row.id} className={`chat-row${row.active ? " is-active" : ""}`}>
              {renaming?.id === row.id ? (
                <input className="chat-row-input" aria-label="Conversation name" autoFocus maxLength={CHAT_LIMITS.title}
                  value={renaming.title} onFocus={(e) => e.currentTarget.select()} onBlur={commit}
                  onChange={(e) => setRenaming({ id: row.id, title: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commit();
                    if (e.key === "Escape") { e.stopPropagation(); setRenaming(null); }
                  }} />
              ) : (
                <>
                  <button type="button" className="chat-row-open" aria-current={row.active ? "true" : undefined}
                    title={row.title} onClick={() => onOpen(row.id)}>
                    <span className="chat-row-title">{row.title}</span>
                    <span className="chat-row-when">{row.when}</span>
                  </button>
                  <span className="chat-row-actions">
                    <IconButton icon="edit" label={`Rename ${row.title}`} onClick={() => setRenaming({ id: row.id, title: row.title })} />
                    <IconButton icon="trash" label={`Remove ${row.title}`} onClick={() => onRemove(row.id, row.title)} />
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
