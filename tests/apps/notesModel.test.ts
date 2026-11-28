import { describe, expect, it } from "vitest";
import type { NoteView } from "../../shared/notes/notes";
import { editPatch, newNotePatch, noteCounts, orderNotes, toggleDonePatch } from "../../renderer/apps/dashboard/notesModel";

const n = (id: string, kind: "todo" | "note", createdAt: number, o: Partial<NoteView> = {}): NoteView =>
  ({ id, kind, text: id, done: false, createdAt, updatedAt: createdAt, ...o });

describe("orderNotes", () => {
  it("puts open to-dos oldest first, then notes newest first, then done to-dos by last update", () => {
    const list = [
      n("d1", "todo", 1, { done: true, updatedAt: 50 }), n("n1", "note", 2), n("t2", "todo", 6),
      n("d2", "todo", 3, { done: true, updatedAt: 90 }), n("n2", "note", 8), n("t1", "todo", 4),
    ];
    expect(orderNotes(list).map((x) => x.id)).toEqual(["t1", "t2", "n2", "n1", "d2", "d1"]);
  });
  it("does not change its input", () => {
    const list = [n("b", "note", 1), n("a", "todo", 2)];
    orderNotes(list);
    expect(list.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("noteCounts", () => {
  it("counts open, done and notes", () => {
    expect(noteCounts([n("a", "todo", 1), n("b", "todo", 2, { done: true }), n("c", "note", 3), n("d", "todo", 4)]))
      .toEqual({ open: 2, done: 1, notes: 1 });
    expect(noteCounts([])).toEqual({ open: 0, done: 0, notes: 0 });
  });
});

describe("patches", () => {
  it("newNotePatch trims and refuses empty text", () => {
    expect(newNotePatch("todo", "  buy milk ")).toEqual({ kind: "todo", text: "buy milk" });
    expect(newNotePatch("note", " \n ")).toBeNull();
  });
  it("editPatch is null when unchanged or empty", () => {
    const note = n("x", "note", 1, { text: "hello" });
    expect(editPatch(note, " hello ")).toBeNull();
    expect(editPatch(note, "  ")).toBeNull();
    expect(editPatch(note, "hello there")).toEqual({ text: "hello there" });
  });
  it("toggleDonePatch flips done", () => {
    expect(toggleDonePatch(n("a", "todo", 1))).toEqual({ done: true });
    expect(toggleDonePatch(n("a", "todo", 1, { done: true }))).toEqual({ done: false });
  });
});
