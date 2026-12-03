import { describe, expect, it } from "vitest";
import {
  TASK_LIMITS, TASK_MESSAGES, healTask, healTaskPatch, taskPatchProblem, toTaskView,
} from "../../shared/tasks/tasks";

const garbage = [undefined, null, 5, "x", [], () => 1];
const ID = "0123456789abcdef";

describe("healTask", () => {
  it("is null for garbage or an empty title", () => {
    for (const g of garbage) expect(healTask(g)).toBeNull();
    for (const t of [undefined, "", "  \n ", 5, null]) expect(healTask({ title: t }), String(t)).toBeNull();
  });

  it("fills defaults", () => {
    expect(healTask({ title: "  a\nb  " })).toEqual({
      title: "a b", notes: "", status: "todo", priority: "normal", due: null, tags: [], projectId: null,
    });
  });

  it("keeps valid fields, replaces invalid ones with defaults, drops unknown keys", () => {
    expect(healTask({
      title: "t", notes: "x\r\ny", status: "doing", priority: "high", due: "2026-12-03",
      tags: ["a", "b"], projectId: ID, extra: 1,
    })).toEqual({
      title: "t", notes: "x\ny", status: "doing", priority: "high", due: "2026-12-03",
      tags: ["a", "b"], projectId: ID,
    });
    const bad = healTask({ title: "t", status: "x", priority: "x", due: "2026-02-31", projectId: "nope" });
    expect(bad).toMatchObject({ status: "todo", priority: "normal", due: null, projectId: null });
    expect(healTask({ title: "t", due: "12/03/2026" })?.due).toBeNull();
  });

  it("applies the limits", () => {
    const t = healTask({
      title: "x".repeat(500), notes: "y".repeat(9000),
      tags: Array.from({ length: 50 }, (_, i) => "t".repeat(60) + i),
    });
    expect(t?.title).toHaveLength(TASK_LIMITS.title);
    expect(t?.notes).toHaveLength(TASK_LIMITS.notes);
    expect(t?.tags.length).toBeLessThanOrEqual(TASK_LIMITS.tags);
    for (const tag of t?.tags ?? []) expect(tag.length).toBeLessThanOrEqual(TASK_LIMITS.tag);
  });
});

describe("toTaskView", () => {
  it("copies every field and the tags array", () => {
    const rec = {
      id: ID, createdAt: 1, updatedAt: 2, title: "a", notes: "n", status: "done" as const,
      priority: "low" as const, due: "2026-01-01", tags: ["x"], projectId: null,
    };
    const view = toTaskView(rec);
    expect(view).toEqual(rec);
    expect(view.tags).not.toBe(rec.tags);
  });
});

describe("healTaskPatch", () => {
  it("is empty for garbage", () => {
    for (const g of garbage) expect(healTaskPatch(g)).toEqual({});
  });

  it("keeps valid keys only and drops unknown ones", () => {
    expect(healTaskPatch({
      title: " hi ", notes: "n", status: "backlog", priority: "high", due: "2026-12-03",
      tags: ["a"], projectId: ID, id: "x", path: "/etc",
    })).toEqual({
      title: "hi", notes: "n", status: "backlog", priority: "high", due: "2026-12-03", tags: ["a"], projectId: ID,
    });
  });

  it("drops invalid values instead of defaulting them", () => {
    expect(healTaskPatch({
      title: "  ", notes: 5, status: "x", priority: "urgent", due: "2026-13-01", tags: "a", projectId: "short",
    })).toEqual({});
    expect(healTaskPatch({ due: 5 })).toEqual({});
    expect(healTaskPatch({ projectId: 5 })).toEqual({});
  });

  it("clears due and projectId with null or an empty string, and notes with an empty string", () => {
    expect(healTaskPatch({ due: null, projectId: null })).toEqual({ due: null, projectId: null });
    expect(healTaskPatch({ due: "", projectId: "", notes: "" })).toEqual({ due: null, projectId: null, notes: "" });
    expect(healTaskPatch({ tags: [] })).toEqual({ tags: [] });
  });

  it("applies the limits", () => {
    expect(healTaskPatch({ title: "x".repeat(900) }).title).toHaveLength(TASK_LIMITS.title);
    expect(healTaskPatch({ notes: "y".repeat(9000) }).notes).toHaveLength(TASK_LIMITS.notes);
  });
});

describe("taskPatchProblem", () => {
  it("needs a title on create", () => {
    expect(taskPatchProblem({}, true)).toBe(TASK_MESSAGES.title);
    expect(taskPatchProblem({ title: "  " }, true)).toBe(TASK_MESSAGES.title);
    expect(taskPatchProblem({ title: "ok" }, true)).toBeNull();
    expect(taskPatchProblem(null, true)).toBe(TASK_MESSAGES.title);
  });

  it("rejects a sent but empty title on update, allows a missing one", () => {
    expect(taskPatchProblem({ title: "" }, false)).toBe(TASK_MESSAGES.title);
    expect(taskPatchProblem({ status: "done" }, false)).toBeNull();
    expect(taskPatchProblem({}, false)).toBeNull();
  });

  it("rejects a sent due that is not a date, but not null or an empty string", () => {
    expect(taskPatchProblem({ due: "soon" }, false)).toBe(TASK_MESSAGES.due);
    expect(taskPatchProblem({ due: 5 }, false)).toBe(TASK_MESSAGES.due);
    expect(taskPatchProblem({ due: null }, false)).toBeNull();
    expect(taskPatchProblem({ due: "" }, false)).toBeNull();
    expect(taskPatchProblem({ due: "2026-12-03" }, false)).toBeNull();
  });

  it("checks the title first", () => {
    expect(taskPatchProblem({ title: "", due: "x" }, false)).toBe(TASK_MESSAGES.title);
  });
});
