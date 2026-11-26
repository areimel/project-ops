import { describe, expect, it } from "vitest";
import {
  NOTE_LIMITS, NOTE_MESSAGES, healNote, healNotePatch, notePatchProblem, toNoteView,
} from "../../shared/notes/notes";

const garbage = [undefined, null, 5, "x", [], () => 1];

describe("healNote", () => {
  it("is null for garbage or empty text", () => {
    for (const g of garbage) expect(healNote(g)).toBeNull();
    for (const t of [undefined, "", "  \n ", 5, null]) expect(healNote({ kind: "note", text: t }), String(t)).toBeNull();
  });

  it("trims, normalises line breaks, cuts to the limit and drops unknown keys", () => {
    expect(healNote({ kind: "note", text: "  a\r\nb\rc  ", extra: 1 })).toEqual({ kind: "note", text: "a\nb\nc", done: false });
    expect(healNote({ kind: "todo", text: "x".repeat(5000) })?.text).toHaveLength(NOTE_LIMITS.text);
  });

  it("falls back to note for an unknown kind and forces done false for notes", () => {
    expect(healNote({ kind: "weird", text: "a", done: true })).toEqual({ kind: "note", text: "a", done: false });
    expect(healNote({ kind: "note", text: "a", done: true })?.done).toBe(false);
    expect(healNote({ kind: "todo", text: "a", done: true })?.done).toBe(true);
    expect(healNote({ kind: "todo", text: "a", done: "yes" })?.done).toBe(false);
  });

  it("the view carries id, times and the three fields", () => {
    expect(toNoteView({ id: "0123456789abcdef", createdAt: 1, updatedAt: 2, kind: "todo", text: "a", done: true }))
      .toEqual({ id: "0123456789abcdef", createdAt: 1, updatedAt: 2, kind: "todo", text: "a", done: true });
  });
});

describe("healNotePatch", () => {
  it("is empty for garbage", () => {
    for (const g of garbage) expect(healNotePatch(g)).toEqual({});
  });

  it("keeps valid keys only, drops invalid values and unknown keys", () => {
    expect(healNotePatch({ kind: "todo", text: " hi ", done: true, id: "x", path: "/etc" }))
      .toEqual({ kind: "todo", text: "hi", done: true });
    expect(healNotePatch({ kind: "other", text: "  ", done: "no" })).toEqual({});
    expect(healNotePatch({ text: "y".repeat(3000) }).text).toHaveLength(NOTE_LIMITS.text);
  });
});

describe("notePatchProblem", () => {
  it("needs text on create and rejects a sent but empty text on update", () => {
    expect(notePatchProblem({}, true)).toBe(NOTE_MESSAGES.text);
    expect(notePatchProblem({ text: "  " }, true)).toBe(NOTE_MESSAGES.text);
    expect(notePatchProblem({ text: "ok" }, true)).toBeNull();
    expect(notePatchProblem({ done: true }, false)).toBeNull();
    expect(notePatchProblem({ text: "" }, false)).toBe(NOTE_MESSAGES.text);
  });
});
