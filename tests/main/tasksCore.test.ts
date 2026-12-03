import { describe, expect, it } from "vitest";
import { editTask, moveTask, withoutDone } from "../../electron/features/tasksCore";
import type { TaskRecord, TaskStatus } from "../../shared/tasks/tasks";

const id = (n: number) => n.toString(16).padStart(16, "0");
const task = (n: number, status: TaskStatus, over: Partial<TaskRecord> = {}): TaskRecord => ({
  id: id(n), createdAt: 1, updatedAt: 100, title: `t${n}`, notes: "", status, priority: "normal", due: null, tags: [], projectId: null, ...over,
});
const list = () => [task(1, "todo"), task(2, "doing"), task(3, "todo"), task(4, "done")];
const ids = (items: readonly TaskRecord[]) => items.map((t) => t.id);

describe("moveTask", () => {
  it("changing the status sets updatedAt on the moved task only", () => {
    const out = moveTask(list(), id(1), "done", null, 500)!;
    expect(ids(out)).toEqual([id(2), id(3), id(4), id(1)]);
    expect(out.find((t) => t.id === id(1))).toMatchObject({ status: "done", updatedAt: 500 });
    expect(out.filter((t) => t.updatedAt === 500)).toHaveLength(1);
  });
  it("a reorder in the same column keeps updatedAt", () => {
    const out = moveTask(list(), id(3), "todo", id(1), 500)!;
    expect(ids(out)).toEqual([id(3), id(1), id(2), id(4)]);
    expect(out.every((t) => t.updatedAt === 100)).toBe(true);
  });
  it("returns null when nothing would change", () => {
    const adjacent = [task(1, "todo"), task(3, "todo"), task(2, "doing")];
    expect(moveTask(adjacent, id(1), "todo", id(3), 500)).toBeNull();
    expect(moveTask(adjacent, id(3), "todo", null, 500)).toBeNull();
    expect(moveTask(adjacent, id(1), "todo", id(1), 500)).toBeNull();
  });
  it("throws Not found for an unknown id", () => {
    expect(() => moveTask(list(), id(9), "todo", null, 1)).toThrow("Not found");
  });
});

describe("editTask", () => {
  it("keeps the index and sets updatedAt for a same-status edit", () => {
    const out = editTask(list(), id(1), { title: "new", tags: ["a"] }, 500);
    expect(ids(out)).toEqual(ids(list()));
    expect(out[0]).toMatchObject({ title: "new", tags: ["a"], updatedAt: 500, createdAt: 1, status: "todo" });
  });
  it("moves to the end of the new column on a status change", () => {
    const out = editTask(list(), id(1), { status: "doing" }, 500);
    expect(ids(out)).toEqual([id(2), id(1), id(3), id(4)]);
    expect(out[1]).toMatchObject({ status: "doing", updatedAt: 500 });
  });
  it("a patch with the same status does not move the task", () => {
    expect(ids(editTask(list(), id(3), { status: "todo" }, 5))).toEqual(ids(list()));
  });
  it("throws for an unknown id and for a result that does not heal", () => {
    expect(() => editTask(list(), id(9), {}, 1)).toThrow("Not found");
    expect(() => editTask(list(), id(1), { title: "" }, 1)).toThrow("Invalid tasks record");
  });
});

describe("withoutDone", () => {
  it("drops done tasks and keeps order", () => {
    expect(ids(withoutDone(list()))).toEqual([id(1), id(2), id(3)]);
  });
});
