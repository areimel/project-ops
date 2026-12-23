import { describe, expect, it } from "vitest";
import { IDLE_RESEARCH, researchReducer, type ResearchAction } from "../../renderer/apps/resources/news/researchModel";

const run = (...actions: ResearchAction[]) => actions.reduce(researchReducer, IDLE_RESEARCH);
const start: ResearchAction = { type: "start", requestId: "one-12345" };
const delta = (text: string, requestId = "one-12345"): ResearchAction => ({ type: "event", event: { requestId, kind: "delta", text } });
const end: ResearchAction = { type: "event", event: { requestId: "one-12345", kind: "end" } };

describe("researchReducer", () => {
  it("loads, streams and finishes", () => {
    expect(run(start).status).toBe("loading");
    expect(run(start, delta("A"), delta("B"))).toMatchObject({ status: "streaming", text: "AB" });
    expect(run(start, delta("A"), end)).toMatchObject({ status: "done", text: "A", stopped: false });
  });
  it("ignores other requests", () => {
    expect(run(start, delta("x", "other-1234")).text).toBe("");
    expect(run(start, { type: "failed", requestId: "other-1234", message: "no" }).status).toBe("loading");
  });
  it("takes nothing after the end, an error or a stop", () => {
    expect(run(start, end, delta("late")).text).toBe("");
    const failed = run(start, { type: "event", event: { requestId: "one-12345", kind: "error", message: "boom" } }, delta("late"));
    expect(failed).toMatchObject({ status: "error", error: "boom", text: "" });
    expect(run(start, delta("A"), { type: "stop" }, delta("B"))).toMatchObject({ status: "done", stopped: true, text: "A" });
  });
  it("keeps sources for the current run, also after it ended", () => {
    const sources = [{ n: 1, title: "T", itemId: null }];
    expect(run(start, end, { type: "sources", requestId: "one-12345", sources }).sources).toEqual(sources);
    expect(run(start, { type: "sources", requestId: "other-1234", sources }).sources).toEqual([]);
  });
  it("starts clean, and a stop with nothing running changes nothing", () => {
    expect(run(start, delta("A"), end, { type: "start", requestId: "two-12345" })).toMatchObject({ text: "", status: "loading" });
    expect(run({ type: "stop" })).toEqual(IDLE_RESEARCH);
  });
});
