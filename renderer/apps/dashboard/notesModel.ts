// Pure logic for the dashboard's notes panel: list order, counts and the patches the form sends.
import type { NoteKind, NotePatch, NoteView } from "../../../shared/notes/notes";

/** Open to-dos first (oldest first, so the list stays put as you add), then notes (newest first), then done to-dos (latest first). */
export function orderNotes(notes: readonly NoteView[]): NoteView[] {
  const rank = (n: NoteView): number => (n.kind === "note" ? 1 : n.done ? 2 : 0);
  return [...notes].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    if (rank(a) === 0) return a.createdAt - b.createdAt;
    if (rank(a) === 1) return b.createdAt - a.createdAt;
    return b.updatedAt - a.updatedAt;
  });
}

export interface NoteCounts { open: number; done: number; notes: number }

export function noteCounts(notes: readonly NoteView[]): NoteCounts {
  const c: NoteCounts = { open: 0, done: 0, notes: 0 };
  for (const n of notes) {
    if (n.kind === "note") c.notes += 1;
    else if (n.done) c.done += 1;
    else c.open += 1;
  }
  return c;
}

/** A new item's patch, or null when the text is empty. */
export function newNotePatch(kind: NoteKind, text: string): NotePatch | null {
  const t = text.trim();
  return t === "" ? null : { kind, text: t };
}

/** An edit's patch, or null when the text is empty or unchanged. */
export function editPatch(note: NoteView, text: string): NotePatch | null {
  const t = text.trim();
  return t === "" || t === note.text ? null : { text: t };
}

export const toggleDonePatch = (note: NoteView): NotePatch => ({ done: !note.done });
