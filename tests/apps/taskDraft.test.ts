import { describe, expect, it } from "vitest";
import type { TaskView } from "../../shared/tasks/tasks";
import { draftOf, draftPatch, draftProblem, newDraft } from "../../renderer/apps/tasks/taskDraft";

const task: TaskView = {
  id: "4000000000000001", createdAt: 1, updatedAt: 1, title: "Fix nav", notes: "a\nb", status: "doing", priority: "high",
  due: "2027-01-15", tags: ["copy", "seo"], projectId: "1000000000000001",
};

describe("draftOf and newDraft", () => {
  it("copies a task, with empty strings for no date and no project", () => {
    expect(draftOf(task)).toEqual({
      title: "Fix nav", notes: "a\nb", status: "doing", priority: "high", due: "2027-01-15", tags: ["copy", "seo"], projectId: "1000000000000001",
    });
    const d = draftOf({ ...task, due: null, projectId: null });
    expect([d.due, d.projectId]).toEqual(["", ""]);
    expect(draftOf(task).tags).not.toBe(task.tags);
  });
  it("starts a new task as todo and normal, then applies the defaults", () => {
    expect(newDraft()).toEqual({ title: "", notes: "", status: "todo", priority: "normal", due: "", tags: [], projectId: "" });
    expect(newDraft({ status: "backlog", projectId: "1000000000000002" })).toMatchObject({ status: "backlog", projectId: "1000000000000002" });
    expect(newDraft({ projectId: null }).projectId).toBe("");
  });
});

describe("draftProblem", () => {
  it("is null for a good draft and for a blank or valid date", () => {
    expect(draftProblem({ ...newDraft(), title: "x" })).toBeNull();
    expect(draftProblem({ ...newDraft(), title: "x", due: "  " })).toBeNull();
    expect(draftProblem({ ...newDraft(), title: "x", due: " 2027-02-28 " })).toBeNull();
  });
  it("flags an empty title and a bad date with the shared words", () => {
    expect(draftProblem(newDraft())).toEqual({ title: "Give the task a title." });
    expect(draftProblem({ ...newDraft(), title: "   " })).toEqual({ title: "Give the task a title." });
    expect(draftProblem({ ...newDraft(), title: "x", due: "2027-02-30" })).toEqual({ due: "Use a full date." });
    expect(draftProblem({ ...newDraft(), due: "tomorrow" })).toEqual({ title: "Give the task a title.", due: "Use a full date." });
  });
});

describe("draftPatch", () => {
  it("sends every field, normalised, for a new task", () => {
    const d = { ...newDraft({ projectId: "1000000000000001" }), title: "  Hello   world ", notes: "n", due: " 2027-01-01 ", tags: ["a", "A", " b "] };
    expect(draftPatch(null, d)).toEqual({
      title: "Hello world", notes: "n", status: "todo", priority: "normal", due: "2027-01-01", tags: ["a", "b"], projectId: "1000000000000001",
    });
    expect(draftPatch(null, { ...newDraft(), title: "x" })).toMatchObject({ due: null, projectId: null, notes: "", tags: [] });
  });
  it("is null when nothing changed, even if the text differs only by spacing", () => {
    expect(draftPatch(task, draftOf(task))).toBeNull();
    expect(draftPatch(task, { ...draftOf(task), title: "  Fix   nav " })).toBeNull();
    expect(draftPatch(task, { ...draftOf(task), due: " 2027-01-15 " })).toBeNull();
  });
  it("sends only the changed fields", () => {
    expect(draftPatch(task, { ...draftOf(task), title: "New", priority: "low" })).toEqual({ title: "New", priority: "low" });
    expect(draftPatch(task, { ...draftOf(task), status: "done" })).toEqual({ status: "done" });
    expect(draftPatch(task, { ...draftOf(task), tags: ["seo", "copy"] })).toEqual({ tags: ["seo", "copy"] });
    expect(draftPatch(task, { ...draftOf(task), notes: "" })).toEqual({ notes: "" });
  });
  it("clears the date and the project with null", () => {
    expect(draftPatch(task, { ...draftOf(task), due: "" })).toEqual({ due: null });
    expect(draftPatch(task, { ...draftOf(task), projectId: "" })).toEqual({ projectId: null });
    expect(draftPatch(task, { ...draftOf(task), due: "2027-03-01" })).toEqual({ due: "2027-03-01" });
  });
  it("does not report a still-empty date or project as a change", () => {
    const bare = { ...task, due: null, projectId: null };
    expect(draftPatch(bare, draftOf(bare))).toBeNull();
  });
});
