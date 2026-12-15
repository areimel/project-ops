import { describe, expect, it } from "vitest";
import { pushToast } from "../renderer/components/common/toastModel";

const t = (id: number, action = false) => ({ id, action: action ? { label: "Undo" } : undefined });
const ids = (l: { id: number }[]) => l.map((x) => x.id);

describe("pushToast", () => {
  it("appends while there is room", () => {
    expect(ids(pushToast([t(1), t(2)], t(3), 4))).toEqual([1, 2, 3]);
  });
  it("drops the oldest toast when full and none has an action", () => {
    expect(ids(pushToast([t(1), t(2), t(3), t(4)], t(5), 4))).toEqual([2, 3, 4, 5]);
  });
  it("keeps an action toast and drops the oldest plain one", () => {
    expect(ids(pushToast([t(1, true), t(2), t(3), t(4)], t(5), 4))).toEqual([1, 3, 4, 5]);
  });
  it("keeps an undo through three more toasts", () => {
    let l = pushToast([], t(1, true), 4);
    for (const id of [2, 3, 4, 5, 6]) l = pushToast(l, t(id), 4);
    expect(l.some((x) => x.id === 1)).toBe(true);
    expect(l).toHaveLength(4);
  });
  it("drops the oldest action toast only when all have one", () => {
    expect(ids(pushToast([t(1, true), t(2, true), t(3, true), t(4, true)], t(5), 4))).toEqual([2, 3, 4, 5]);
  });
  it("does not change the input", () => {
    const l = [t(1), t(2)];
    pushToast(l, t(3), 2);
    expect(ids(l)).toEqual([1, 2]);
  });
});
