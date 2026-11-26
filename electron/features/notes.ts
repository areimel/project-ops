// The notes feature: what electron/ipc/notes.ts calls. Patches from the page are untrusted and healed here.
import {
  NOTE_LIMITS, NOTE_MESSAGES, healNotePatch, notePatchProblem, toNoteView, type NoteView,
} from "../../shared/notes/notes";
import { emit } from "../ipc/handle";
import { notesStore } from "../store/notes";

export const listViews = (): NoteView[] => notesStore().list().map(toNoteView);

let initialised = false;

/** Subscribes the page push to the store, once. Call after app ready. */
export function initNotes(): void {
  if (initialised) return;
  initialised = true;
  notesStore().onChange((items) => emit("notes:changed", items.map(toNoteView)));
}

function check(raw: unknown, requireAll: boolean): void {
  const problem = notePatchProblem(raw, requireAll);
  if (problem) throw new Error(problem);
}

export function create(raw: unknown): NoteView {
  const store = notesStore();
  if (store.list().length >= NOTE_LIMITS.max) throw new Error(NOTE_MESSAGES.full);
  check(raw, true);
  return toNoteView(store.create(healNotePatch(raw)));
}

export function update(id: string, raw: unknown): NoteView {
  check(raw, false);
  return toNoteView(notesStore().update(id, healNotePatch(raw)));
}

export function remove(id: string): void {
  notesStore().remove(id);
}

/** Removes every done to-do and returns how many. */
export function clearDone(): number {
  const store = notesStore();
  const all = store.list();
  const keep = all.filter((n) => !(n.kind === "todo" && n.done));
  if (keep.length !== all.length) store.replaceAll(keep);   // one write and one push, not one per item
  return all.length - keep.length;
}
