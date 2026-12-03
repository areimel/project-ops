import { describe, expect, it } from "vitest";
import {
  columnIdOf, containerOf, dragOver, dropTarget, orderOf, reconcile, statusOfColumnId, type BoardOrder,
 sameOrder } from "../../renderer/apps/tasks/boardDnd";
import type { TaskStatus } from "../../shared/tasks/tasks";

const o = (b: Partial<BoardOrder> = {}): BoardOrder => ({ backlog: [], todo: [], doing: [], done: [], ...b });

describe("orderOf and column ids", () => {
  it("lists the ids of every column", () => {
    expect(orderOf({ backlog: [{ id: "a" }], todo: [], doing: [{ id: "b" }, { id: "c" }], done: [] })).toEqual(o({ backlog: ["a"], doing: ["b", "c"] }));
  });
  it("round-trips a column id and rejects anything else", () => {
    expect(columnIdOf("doing")).toBe("column:doing");
    expect(statusOfColumnId("column:doing")).toBe("doing");
    for (const bad of ["doing", "column:", "column:nope", "", "x column:todo"]) expect(statusOfColumnId(bad)).toBeNull();
  });
  it("finds the container of a task id or a column id", () => {
    const order = o({ todo: ["a"], done: ["b"] });
    expect(containerOf(order, "b")).toBe("done");
    expect(containerOf(order, "column:backlog")).toBe("backlog");
    expect(containerOf(order, "zzz")).toBeNull();
  });
});

describe("dragOver", () => {
  const order = o({ backlog: ["a", "b"], todo: ["c", "d", "e"], done: [] });
  it("returns the same reference when nothing changes", () => {
    expect(dragOver(order, "a", "a")).toBe(order);
    expect(dragOver(order, "zzz", "c")).toBe(order);
    expect(dragOver(order, "a", "zzz")).toBe(order);
    expect(dragOver(order, "column:todo", "c")).toBe(order);
    expect(dragOver(order, "b", "column:backlog")).toBe(order);   // already last in its own column
    const same = o({ todo: ["x", "y"] });
    expect(dragOver(same, "x", "y")).not.toBe(same);              // a real move is a new object
  });
  it("moves to the end of another column when over its column id", () => {
    const r = dragOver(order, "a", "column:todo");
    expect(r).toEqual(o({ backlog: ["b"], todo: ["c", "d", "e", "a"] }));
    expect(r.doing).toBe(order.doing);
    expect(order.backlog).toEqual(["a", "b"]);
  });
  it("moves into an empty column over its id", () => {
    expect(dragOver(order, "c", "column:done")).toEqual(o({ backlog: ["a", "b"], todo: ["d", "e"], done: ["c"] }));
  });
  it("moves to the end of its own column over its column id", () => {
    expect(dragOver(order, "c", "column:todo").todo).toEqual(["d", "e", "c"]);
  });
  it("goes before the task it is over in another column", () => {
    expect(dragOver(order, "a", "d")).toEqual(o({ backlog: ["b"], todo: ["c", "a", "d", "e"] }));
    expect(dragOver(order, "a", "c").todo).toEqual(["a", "c", "d", "e"]);
  });
  it("uses arrayMove inside a column", () => {
    expect(dragOver(order, "c", "e").todo).toEqual(["d", "e", "c"]);
    expect(dragOver(order, "e", "c").todo).toEqual(["e", "c", "d"]);
    expect(dragOver(order, "c", "d").todo).toEqual(["d", "c", "e"]);
  });
});

describe("dropTarget", () => {
  const all: { id: string; status: TaskStatus }[] = [
    { id: "a", status: "todo" }, { id: "h1", status: "todo" }, { id: "b", status: "todo" }, { id: "h2", status: "todo" },
    { id: "c", status: "todo" }, { id: "x", status: "doing" },
  ];
  it("is null when the task is not in the order", () => expect(dropTarget(o(), "a", all)).toBeNull());
  it("uses the next shown task when one follows", () => {
    expect(dropTarget(o({ todo: ["b", "a", "c"] }), "a", all)).toEqual({ status: "todo", beforeId: "c" });
  });
  it("uses the next task of the FULL column when the shown ones are filtered and the drop is last", () => {
    // shown: a, b, c (h1 and h2 hidden); a was dragged to after b: full column without a is h1 b h2 c
    expect(dropTarget(o({ todo: ["b", "a"] }), "a", all)).toEqual({ status: "todo", beforeId: "h2" });
  });
  it("is null at the true end of the column", () => {
    expect(dropTarget(o({ todo: ["a", "b", "c"] }), "c", all)).toEqual({ status: "todo", beforeId: "h2" });   // h2 is hidden but still before c's old slot
    expect(dropTarget(o({ todo: ["a", "c", "b"] }), "b", all)).toEqual({ status: "todo", beforeId: null });
  });
  it("is null when nothing else is shown", () => {
    expect(dropTarget(o({ done: ["a"] }), "a", all)).toEqual({ status: "done", beforeId: null });
  });
  it("lands in another column after its last shown task, before a hidden one that follows", () => {
    const hidden = [{ id: "d1", status: "done" as const }, { id: "d2", status: "done" as const }, { id: "a", status: "todo" as const }];
    expect(dropTarget(o({ done: ["d1", "a"] }), "a", hidden)).toEqual({ status: "done", beforeId: "d2" });
    expect(dropTarget(o({ done: ["d1", "d2", "a"] }), "a", hidden)).toEqual({ status: "done", beforeId: null });
  });
});

describe("reconcile", () => {
  it("gives fresh when nothing is dragged, or order itself when equal", () => {
    const order = o({ todo: ["a", "b"] });
    const fresh = o({ todo: ["a", "b", "n"] });
    expect(reconcile(order, fresh, null)).toBe(fresh);
    expect(reconcile(order, o({ todo: ["a", "b"] }), null)).toBe(order);
  });
  it("gives fresh when the active task is gone", () => {
    const order = o({ doing: ["a"], todo: ["b"] });
    const fresh = o({ todo: ["b"] });
    expect(reconcile(order, fresh, "a")).toBe(fresh);
  });
  it("keeps the active task where the drag put it", () => {
    // dragged a from backlog into todo before c; a push moved nothing
    const order = o({ backlog: ["b"], todo: ["a", "c"] });
    const fresh = o({ backlog: ["a", "b"], todo: ["c"] });
    expect(reconcile(order, fresh, "a")).toBe(order);
  });
  it("adds new tasks, drops removed ones and keeps the active one in place", () => {
    const order = o({ todo: ["x", "a", "y"] });
    const fresh = o({ todo: ["x", "y", "n"], backlog: ["m"] });   // a is gone from fresh? no: add it
    const withA = o({ todo: ["x", "y", "n"], backlog: ["a", "m"] });
    expect(reconcile(order, withA, "a")).toEqual(o({ todo: ["x", "a", "y", "n"], backlog: ["m"] }));
    // active removed by the push: result is fresh
    expect(reconcile(order, fresh, "a")).toBe(fresh);
  });
  it("puts the active task at the end when the id after it vanished", () => {
    const order = o({ todo: ["a", "gone"] });
    const fresh = o({ todo: ["p", "q"], backlog: ["a"] });
    expect(reconcile(order, fresh, "a")).toEqual(o({ todo: ["p", "q", "a"] }));
  });
  it("puts it before the id that follows it when that id moved to another column", () => {
    const order = o({ todo: ["a", "b"] });
    const fresh = o({ todo: ["a"], done: ["b"] });
    expect(reconcile(order, fresh, "a")).toEqual(o({ todo: ["a"], done: ["b"] }));
  });
  it("keeps the active task in the dragged column when a push moves it elsewhere", () => {
    const order = o({ doing: ["a"] });
    const fresh = o({ backlog: ["a"], doing: ["z"] });
    expect(reconcile(order, fresh, "a")).toEqual(o({ doing: ["z", "a"] }));
  });
  it("does not change its inputs", () => {
    const order = o({ todo: ["a", "b"] });
    const fresh = o({ backlog: ["a"], todo: ["b"] });
    reconcile(order, fresh, "a");
    expect(fresh).toEqual(o({ backlog: ["a"], todo: ["b"] }));
  });
});

describe("sameOrder", () => {
  it("is true for equal arrangements, whatever the object", () => {
    expect(sameOrder(o({ todo: ["a", "b"] }), o({ todo: ["a", "b"] }))).toBe(true);
  });
  it("is false when a card changed place or column", () => {
    expect(sameOrder(o({ todo: ["a", "b"] }), o({ todo: ["b", "a"] }))).toBe(false);
    expect(sameOrder(o({ todo: ["a", "b"] }), o({ todo: ["a"], doing: ["b"] }))).toBe(false);
  });
});
