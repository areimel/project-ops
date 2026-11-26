import { useRef, useState, type KeyboardEvent } from "react";
import { NOTE_LIMITS, type NoteView } from "../../../shared/notes/notes";
import { Checkbox } from "../../components/common/Checkbox";
import { IconButton } from "../../components/common/IconButton";
import { TextArea } from "../../components/common/TextArea";
import { TextField } from "../../components/common/TextField";
import { cx } from "../../utils/cx";
import { editPatch, toggleDonePatch } from "./notesModel";
import type { NotePatch } from "../../../shared/notes/notes";

interface Props {
  note: NoteView;
  onPatch(id: string, patch: NotePatch): Promise<unknown> | void;
  onRemove(note: NoteView): void;
}

/** One to-do or note: shows its text, or an inline field while editing (Enter or blur saves, Escape cancels). */
export function NoteRow({ note, onPatch, onRemove }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const settled = useRef(false);
  const isNote = note.kind === "note";

  const begin = () => { settled.current = false; setDraft(note.text); };
  const finish = (save: boolean) => {
    if (settled.current) return;
    settled.current = true;
    const patch = save && draft !== null ? editPatch(note, draft) : null;
    setDraft(null);
    if (patch) void onPatch(note.id, patch);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
    // A note holds line breaks, so Enter adds one there and Ctrl/Cmd+Enter saves.
    else if (isNote && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(true); }
  };

  return (
    <li className={cx("dashboard-notes-row", note.done && "is-done")}>
      {note.kind === "todo" && (
        <Checkbox checked={note.done} hideLabel label={`Done: ${note.text}`} onChange={() => void onPatch(note.id, toggleDonePatch(note))} />
      )}
      <div className="dashboard-notes-body">
        {draft === null ? (
          <>
            {isNote && <span className="dashboard-notes-mark">Note</span>}
            <span className="dashboard-notes-text">{note.text}</span>
          </>
        ) : isNote ? (
          <TextArea label="Edit note" hideLabel autoFocus maxLength={NOTE_LIMITS.text} rows={3} value={draft} onChange={setDraft}
            onKeyDown={onKeyDown} onBlur={() => finish(true)} />
        ) : (
          <TextField label="Edit to-do" hideLabel autoFocus maxLength={NOTE_LIMITS.text} value={draft} onChange={setDraft}
            onKeyDown={onKeyDown} onEnter={() => finish(true)} onBlur={() => finish(true)} />
        )}
      </div>
      {draft === null && (
        <span className="dashboard-notes-actions">
          <IconButton icon="pencil" label={`Edit: ${note.text}`} onClick={begin} />
          <IconButton icon="trash" label={`Remove: ${note.text}`} onClick={() => onRemove(note)} />
        </span>
      )}
    </li>
  );
}
