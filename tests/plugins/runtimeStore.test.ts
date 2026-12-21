import { beforeEach, describe, expect, it } from "vitest";
import { getRunStatus, setRunStatus } from "../../renderer/plugins/runtimeStore";

describe("runtime status store", () => {
  beforeEach(() => { setRunStatus("a", null); setRunStatus("b", null); });

  it("sets and overwrites", () => {
    setRunStatus("a", { phase: "starting" });
    expect(getRunStatus().a).toEqual({ phase: "starting" });
    setRunStatus("a", { phase: "failed", error: "x" });
    expect(getRunStatus().a).toEqual({ phase: "failed", error: "x" });
  });

  it("null deletes", () => {
    setRunStatus("b", { phase: "starting" });
    setRunStatus("b", null);
    expect("b" in getRunStatus()).toBe(false);
  });

  it("the snapshot changes identity only on a change", () => {
    const before = getRunStatus();
    setRunStatus("a", null);
    expect(getRunStatus()).toBe(before);
    setRunStatus("a", { phase: "starting" });
    expect(getRunStatus()).not.toBe(before);
  });
});
