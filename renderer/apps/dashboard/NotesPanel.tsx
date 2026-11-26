import { useState } from "react";
import { NOTE_KINDS, NOTE_LIMITS, NOTE_MESSAGES, type NoteKind, type NoteView } from "../../../shared/notes/notes";
import { Button } from "../../components/common/Button";
import { MosaicCell } from "../../components/common/Mosaic";
import { Segmented } from "../../components/common/Segmented";
import { Spinner } from "../../components/common/Spinner";
import { TextArea } from "../../components/common/TextArea";
import { TextField } from "../../components/common/TextField";
import { useAttempt } from "../../hooks/useAttempt";
import { useNotes } from "../../hooks/useNotes";
import { useShell } from "../../shell/ShellContext";
import { NoteRow } from "./NoteRow";
import { newNotePatch, noteCounts, orderNotes } from "./notesModel";
import "./notes.css";

const KIND_OPTIONS = NOTE_KINDS.map((value) => ({ value, label: value === "todo" ? "To-do" : "Note" }));

/** The owner's own to-dos and notes, kept in dashboard-notes.json. */
export function NotesPanel({ span, narrowSpan }: { span?: number; narrowSpan?: 6 | 12 }) {
  const api = useNotes();
  const attempt = useAttempt();
  const { confirm, toast } = useShell();
  const [kind, setKind] = useState<NoteKind>("todo");
  const [text, setText] = useState("");

  const counts = noteCounts(api.notes);
  const full = api.notes.length >= NOTE_LIMITS.max;
  const patch = newNotePatch(kind, text);

  const add = () => {
    if (!patch || full) return;
    setText("");
    void attempt(() => api.create(patch)).then((ok) => { if (!ok) setText(text); });
  };

  const remove = (n: NoteView) => {
    void attempt(() => api.remove(n.id)).then((ok) => {
      if (ok) toast("info", "Removed", { label: "Undo", run: () => void attempt(() => api.create({ kind: n.kind, text: n.text, done: n.done }), "Restored") });
    });
  };

  const clearDone = async () => {
    const ok = await confirm({
      title: `Clear ${counts.done} done ${counts.done === 1 ? "to-do" : "to-dos"}?`,
      body: "They are deleted for good. Open to-dos and notes stay.", confirmLabel: "Clear", danger: true,
    });
    if (ok) void attempt(() => api.clearDone(), (n) => `Cleared ${n} done`);
  };

  const body = api.status === "loading" ? (
    <div className="dashboard-notes-state"><Spinner label="Loading notes" /></div>
  ) : api.status === "error" ? (
    <p className="hint dashboard-hint">Your notes could not be loaded: {api.error} <Button variant="link" onClick={() => void api.reload()}>Try again</Button></p>
  ) : api.notes.length === 0 ? (
    <p className="hint dashboard-hint">Jot down what's next. To-dos and notes stay on this computer, in plain text, so keep passwords out of them.</p>
  ) : (
    <ul className="dashboard-notes-list" aria-label="Notes and to-dos">
      {orderNotes(api.notes).map((n) => (
        <NoteRow key={n.id} note={n} onRemove={remove} onPatch={(id, p) => attempt(() => api.update(id, p))} />
      ))}
    </ul>
  );

  return (
    <MosaicCell label="Notes and to-dos" end={<span className="dashboard-notes-count">{counts.open} open</span>} span={span} narrowSpan={narrowSpan}>
      <div className="dashboard-notes-add">
        <Segmented label="Kind" options={KIND_OPTIONS} value={kind} onChange={setKind} />
        <div className="dashboard-notes-field">
          {kind === "todo" ? (
            <TextField label="New to-do" hideLabel placeholder="Add a to-do" value={text} onChange={setText}
              maxLength={NOTE_LIMITS.text} onEnter={add} />
          ) : (
            <TextArea label="New note" hideLabel placeholder="Write a note (Ctrl+Enter adds it)" rows={2} value={text} onChange={setText}
              maxLength={NOTE_LIMITS.text}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } }} />
          )}
        </div>
        <Button variant="quiet" icon="plus" disabled={!patch || full} title={full ? NOTE_MESSAGES.full : undefined} onClick={add}>Add</Button>
      </div>
      {body}
      {counts.done > 0 && (
        <div className="dashboard-notes-foot">
          <Button variant="quiet" onClick={() => void clearDone()}>Clear done</Button>
        </div>
      )}
    </MosaicCell>
  );
}
