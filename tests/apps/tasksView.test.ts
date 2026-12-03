import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_FILTERS } from "../../renderer/apps/tasks/tasksModel";
import {
  TASK_VIEW_KEY, healTaskView, loadTaskView, saveTaskView, updateStoredTaskFilters,
} from "../../renderer/apps/tasks/tasksViewStore";

const ID = "1000000000000001";

describe("healTaskView", () => {
  it("gives the defaults for anything that is not an object", () => {
    for (const raw of [null, undefined, 1, "x", [], {}, { filters: 3 }, { filters: [] }]) {
      expect(healTaskView(raw)).toEqual({ filters: DEFAULT_FILTERS });
    }
  });
  it("keeps good values", () => {
    const raw = { filters: { query: "nav", project: ID, priorities: ["low", "high"] } };
    expect(healTaskView(raw)).toEqual({ filters: { query: "nav", project: ID, priorities: ["low", "high"] } });
    expect(healTaskView({ filters: { project: "none" } }).filters.project).toBe("none");
  });
  it("cuts the query to 200 and drops a non-string one", () => {
    expect(healTaskView({ filters: { query: "x".repeat(300) } }).filters.query).toHaveLength(200);
    expect(healTaskView({ filters: { query: 5 } }).filters.query).toBe("");
  });
  it("drops a project that is neither none nor a record id", () => {
    for (const p of ["", "abc", 7, {}, "ZZZZZZZZZZZZZZZZ"]) expect(healTaskView({ filters: { project: p } }).filters.project).toBeNull();
  });
  it("keeps known priorities once, in the fixed order", () => {
    expect(healTaskView({ filters: { priorities: ["high", "bogus", "low", "high", 3] } }).filters.priorities).toEqual(["low", "high"]);
    expect(healTaskView({ filters: { priorities: "high" } }).filters.priorities).toEqual([]);
  });
});

// No DOM here: a minimal in-memory localStorage stands in for the browser's, and is removed afterwards.
type Stub = { data: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void };
let previous: unknown;
let hadOwn = false;
function install(throwing = false): Stub {
  const data = new Map<string, string>();
  const stub: Stub = {
    data,
    getItem: (k) => { if (throwing) throw new Error("off"); return data.get(k) ?? null; },
    setItem: (k, v) => { if (throwing) throw new Error("full"); data.set(k, v); },
  };
  (globalThis as unknown as { localStorage?: Stub }).localStorage = stub;
  return stub;
}
beforeEach(() => {
  hadOwn = Object.prototype.hasOwnProperty.call(globalThis, "localStorage");
  previous = (globalThis as { localStorage?: unknown }).localStorage;
});
afterEach(() => {
  if (hadOwn) (globalThis as { localStorage?: unknown }).localStorage = previous;
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe("the stored view", () => {
  it("round-trips through save and load", () => {
    install();
    saveTaskView({ filters: { query: "a", project: "none", priorities: ["high"] } });
    expect(loadTaskView()).toEqual({ filters: { query: "a", project: "none", priorities: ["high"] } });
  });
  it("heals bad stored JSON and survives storage that is off", () => {
    const s = install();
    s.data.set(TASK_VIEW_KEY, "{nope");
    expect(loadTaskView()).toEqual({ filters: DEFAULT_FILTERS });
    install(true);
    expect(loadTaskView()).toEqual({ filters: DEFAULT_FILTERS });
    expect(() => saveTaskView({ filters: DEFAULT_FILTERS })).not.toThrow();
    expect(() => updateStoredTaskFilters((f) => f)).not.toThrow();
  });
  it("updateStoredTaskFilters changes only the filters", () => {
    const s = install();
    saveTaskView({ filters: { query: "keep", project: null, priorities: [] } });
    updateStoredTaskFilters((f) => ({ ...DEFAULT_FILTERS, project: ID, query: f.query + "!" }));
    expect(JSON.parse(s.data.get(TASK_VIEW_KEY) as string)).toEqual({ filters: { query: "keep!", project: ID, priorities: [] } });
  });
});
