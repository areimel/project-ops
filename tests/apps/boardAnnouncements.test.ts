import { describe, expect, it } from "vitest";
import { BOARD_INSTRUCTIONS, boardAnnouncements, type TaskSpot } from "../../renderer/apps/tasks/boardAnnouncements";

const spots: Record<string, TaskSpot> = {
  nav: { title: "Fix the nav", status: "todo", position: 2, size: 5 },
  moved: { title: "Fix the nav", status: "doing", position: 1, size: 3 },
  last: { title: "Fix the nav", status: "done", position: 4, size: 4 },
};
const a = boardAnnouncements((id) => spots[id] ?? null);

describe("boardAnnouncements", () => {
  it("announces a pick up", () =>
    expect(a.onDragStart({ active: { id: "nav" } })).toBe("Picked up Fix the nav. Position 2 of 5 in To do."));
  it("announces a move over a column or task", () => {
    expect(a.onDragOver({ active: { id: "moved" }, over: { id: "column:doing" } })).toBe("Fix the nav moved to In progress, position 1 of 3.");
  });
  it("announces leaving every column", () =>
    expect(a.onDragOver({ active: { id: "nav" }, over: null })).toBe("Fix the nav is no longer over a column."));
  it("announces a drop", () =>
    expect(a.onDragEnd({ active: { id: "last" }, over: { id: 7 } })).toBe("Fix the nav dropped in Done, position 4 of 4."));
  it("announces a drop outside", () =>
    expect(a.onDragEnd({ active: { id: "nav" }, over: null })).toBe("Fix the nav was dropped outside a column and did not move."));
  it("announces a cancel with where it is back", () =>
    expect(a.onDragCancel({ active: { id: "nav" } })).toBe("Moving Fix the nav was cancelled. It is back in To do."));
  it("says nothing for an unknown id or a column id", () => {
    expect(a.onDragStart({ active: { id: "zzz" } })).toBe("");
    expect(a.onDragOver({ active: { id: "column:todo" }, over: { id: "nav" } })).toBe("");
    expect(a.onDragEnd({ active: { id: "zzz" }, over: null })).toBe("");
    expect(a.onDragCancel({ active: { id: "zzz" } })).toBe("");
  });
  it("accepts numeric ids", () => {
    const num = boardAnnouncements((id) => (id === "5" ? spots.nav : null));
    expect(num.onDragStart({ active: { id: 5 } })).toContain("Picked up");
  });
});

describe("BOARD_INSTRUCTIONS", () => {
  it("names the keys", () => expect(BOARD_INSTRUCTIONS).toBe(
    "Press space to pick up a task. Use the arrow keys to move it, space to drop it, escape to cancel."));
});
