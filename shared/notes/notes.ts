// The owner's hand-written notes and to-dos (dashboard-notes.json), shown on the dashboard.
// Main-only collection; the page edits one through a healed NotePatch.
import type { CollectionSpec, RecordBase } from "../collections/base";
import { bool, isObject, text } from "../collections/heal";

export const NOTE_LIMITS = { max: 200, text: 2000 } as const;
export const NOTE_KINDS = ["todo", "note"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export interface NoteFields {
  kind: NoteKind;
  text: string;      // never empty; line breaks kept as \n
  done: boolean;     // always false for a note
}

export interface NoteView extends NoteFields { id: string; createdAt: number; updatedAt: number }

/** What the page may send for a new note or an edit: only the keys it wants to set. */
export type NotePatch = Partial<NoteFields>;

const isKind = (x: unknown): x is NoteKind => typeof x === "string" && (NOTE_KINDS as readonly string[]).includes(x);

/** A stored record's fields; null when the text is empty. An unknown kind becomes a note. */
export function healNote(raw: unknown): NoteFields | null {
  if (!isObject(raw)) return null;
  const body = text(raw.text, NOTE_LIMITS.text);
  if (body === "") return null;
  const kind: NoteKind = isKind(raw.kind) ? raw.kind : "note";
  return { kind, text: body, done: kind === "todo" ? bool(raw.done, false) : false };
}

/** Keeps only `kind`, `text` and `done` with valid values; an invalid value drops that key, it never becomes a default. */
export function healNotePatch(raw: unknown): NotePatch {
  const out: NotePatch = {};
  if (!isObject(raw)) return out;
  if (isKind(raw.kind)) out.kind = raw.kind;
  const body = text(raw.text, NOTE_LIMITS.text);
  if (body !== "") out.text = body;
  if (typeof raw.done === "boolean") out.done = raw.done;
  return out;
}

export const NOTE_MESSAGES = {
  text: "Write something first.",
  full: `You can keep at most ${NOTE_LIMITS.max} notes and to-dos.`,
} as const;

/**
 * Why a raw patch cannot be saved, in the owner's words, or null. A `text` that was sent but did not survive
 * healing is an error; with `requireAll` (a new note) a missing text is one too.
 */
export function notePatchProblem(raw: unknown, requireAll: boolean): string | null {
  const sent = isObject(raw) ? raw : {};
  const patch = healNotePatch(raw);
  if (patch.text === undefined && (requireAll || Object.hasOwn(sent, "text"))) return NOTE_MESSAGES.text;
  return null;
}

/** Only main opens it (openCollection(noteSpec)). */
export const noteSpec: CollectionSpec<NoteFields> = {
  name: "dashboard-notes", version: 1, max: NOTE_LIMITS.max, heal: healNote,
};

export function toNoteView(record: RecordBase & NoteFields): NoteView {
  return {
    id: record.id, createdAt: record.createdAt, updatedAt: record.updatedAt,
    kind: record.kind, text: record.text, done: record.done,
  };
}
