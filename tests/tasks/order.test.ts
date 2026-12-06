import { describe, expect, it } from "vitest";
import { columnIds, placeTask } from "../../shared/tasks/order";
import type { TaskStatus } from "../../shared/tasks/tasks";

interface T { id: string; status: TaskStatus }
const mk = (spec: string): T[] => spec.split(" ").map((s) => ({ id: s.slice(1), status: ({ b: "backlog", t: "todo", d: "doing", x: "done" } as const)[s[0] as "b"] }));
const ids = (a: T[]) => a.map((t) => t.id);
// b=backlog t=todo d=doing x=done
const base = mk("t1 b2 t3 d4 t5 b6");

describe("placeTask", () => {
  it("moves within a column before an anchor", () => {
    expect(ids(placeTask(base, "5", "todo", "1"))).toEqual(["5", "1", "2", "3", "4", "6"]);
    expect(columnIds(placeTask(base, "5", "todo", "3"), "todo")).toEqual(["1", "5", "3"]);
  });

  it("moves to the end of the column with a null anchor", () => {
    const r = placeTask(base, "1", "todo", null);
    expect(columnIds(r, "todo")).toEqual(["3", "5", "1"]);
    expect(ids(r)).toEqual(["2", "3", "4", "5", "1", "6"]);
  });

  it("moves across columns before an anchor", () => {
    const r = placeTask(base, "1", "backlog", "6");
    expect(r.find((t) => t.id === "1")?.status).toBe("backlog");
    expect(columnIds(r, "backlog")).toEqual(["2", "1", "6"]);
  });

  it("moves across columns to the end", () => {
    const r = placeTask(base, "3", "backlog", null);
    expect(columnIds(r, "backlog")).toEqual(["2", "6", "3"]);
    expect(ids(r).indexOf("3")).toBe(ids(r).indexOf("6") + 1);
  });

  it("keeps the index when beforeId is the item itself", () => {
    const r = placeTask(base, "4", "done", "4");
    expect(ids(r)).toEqual(ids(base));
    expect(r[3].status).toBe("done");
  });

  it("treats an unknown or wrong-column anchor as the end of the column", () => {
    expect(columnIds(placeTask(base, "1", "todo", "zzz"), "todo")).toEqual(["3", "5", "1"]);
    expect(columnIds(placeTask(base, "1", "todo", "2"), "todo")).toEqual(["3", "5", "1"]);
    expect(columnIds(placeTask(base, "1", "backlog", "3"), "backlog")).toEqual(["2", "6", "1"]);
  });

  it("goes to the end of the flat array when the target column is empty", () => {
    const r = placeTask(base, "1", "done", null);
    expect(ids(r)).toEqual(["2", "3", "4", "5", "6", "1"]);
    expect(r[5].status).toBe("done");
    expect(ids(placeTask(base, "1", "done", "3")).at(-1)).toBe("1");
  });

  it("returns an unchanged copy for an unknown id", () => {
    const r = placeTask(base, "nope", "done", null);
    expect(r).toEqual(base);
    expect(r).not.toBe(base);
  });

  it("is a no-op move for a lone item and keeps other objects identical", () => {
    const one = mk("t1");
    expect(placeTask(one, "1", "todo", null)).toEqual(one);
    const r = placeTask(base, "1", "doing", null);
    expect(r.find((t) => t.id === "2")).toBe(base[1]);
    expect(base[0].status).toBe("todo");
  });

  it("works on an empty list", () => {
    expect(placeTask([], "1", "todo", null)).toEqual([]);
  });
});

describe("columnIds", () => {
  it("lists one column in order", () => {
    expect(columnIds(base, "todo")).toEqual(["1", "3", "5"]);
    expect(columnIds(base, "done")).toEqual([]);
  });
});
