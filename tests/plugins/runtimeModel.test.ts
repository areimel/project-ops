import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTIVATE_TIMEOUT_MS, createDisposers, failureText, planChanges, runList, shouldRun, withTimeout } from "../../renderer/plugins/runtimeModel";
import type { PluginsState, PluginView } from "../../shared/plugins/view";

const view = (o: Partial<PluginView> = {}): PluginView => ({
  id: "hello", name: "Hello", version: "1.0.0", author: "A", description: "", kind: "code", enabled: true, source: "folder",
  state: "ok", reason: "", lastError: "", themes: [], hasAuthorUrl: false, hasMainPart: false, installedAt: 5, ...o,
});
const open: PluginsState = { restricted: false, safeMode: false };

describe("disposers", () => {
  it("disposeAll runs every disposer in reverse order, once", () => {
    const calls: string[] = [];
    const d = createDisposers();
    for (const n of ["a", "b", "c"]) d.add(() => calls.push(n));
    d.disposeAll();
    expect(calls).toEqual(["c", "b", "a"]);
    d.disposeAll();
    expect(calls).toEqual(["c", "b", "a"]);
  });

  it("a disposer that throws does not stop the others", () => {
    const calls: string[] = [];
    const d = createDisposers();
    d.add(() => calls.push("a"));
    d.add(() => { throw new Error("boom"); });
    d.add(() => calls.push("c"));
    expect(d.disposeAll()).toEqual(["boom"]);
    expect(calls).toEqual(["c", "a"]);
  });

  it("add after close runs the function at once", () => {
    const d = createDisposers();
    d.disposeAll();
    const fn = vi.fn();
    d.add(fn);
    expect(fn).toHaveBeenCalledOnce();
    expect(d.closed).toBe(true);
  });

  it("the returned undo removes one disposer", () => {
    const calls: string[] = [];
    const d = createDisposers();
    d.add(() => calls.push("a"));
    const undoB = d.add(() => calls.push("b"));
    d.add(() => calls.push("c"));
    undoB();
    undoB();
    d.disposeAll();
    expect(calls).toEqual(["c", "a"]);
  });
});

describe("shouldRun", () => {
  it("runs an enabled, ok code plugin when not restricted or in safe mode", () => {
    expect(shouldRun(view(), open)).toBe(true);
  });
  it.each([
    ["data kind", view({ kind: "data" }), open],
    ["disabled", view({ enabled: false }), open],
    ["damaged", view({ state: "damaged" }), open],
    ["needs-app", view({ state: "needs-app" }), open],
    ["needs-api", view({ state: "needs-api" }), open],
    ["restricted", view(), { restricted: true, safeMode: false }],
    ["safe mode", view(), { restricted: false, safeMode: true }],
  ])("not for %s", (_n, v, s) => { expect(shouldRun(v, s)).toBe(false); });
});

describe("runList and planChanges", () => {
  it("runList sorts by id and stamps from installedAt", () => {
    const l = runList([view({ id: "zeta", installedAt: 2 }), view({ id: "alpha", installedAt: 1 })], open);
    expect(l).toEqual([{ id: "alpha", stamp: 1 }, { id: "zeta", stamp: 2 }]);
  });

  it("an update stops and restarts", () => {
    expect(planChanges([{ id: "a", stamp: 1 }, { id: "b", stamp: 1 }], [{ id: "b", stamp: 2 }, { id: "c", stamp: 1 }]))
      .toEqual({ stop: ["a", "b"], start: ["b", "c"] });
  });

  it("identical lists change nothing", () => {
    const l = [{ id: "a", stamp: 1 }];
    expect(planChanges(l, l)).toEqual({ stop: [], start: [] });
  });
});

describe("withTimeout", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("rejects after 10 s with the owner text", async () => {
    vi.useFakeTimers();
    const p = withTimeout(new Promise<void>(() => {}), ACTIVATE_TIMEOUT_MS, "This plugin took longer than 10 seconds to start, so it was stopped.");
    let state = "pending";
    p.catch((e: Error) => { state = e.message; });
    await vi.advanceTimersByTimeAsync(9999);
    expect(state).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    expect(state).toBe("This plugin took longer than 10 seconds to start, so it was stopped.");
  });

  it("resolves when the promise wins and clears the timer", async () => {
    vi.useFakeTimers();
    await expect(withTimeout(Promise.resolve(7), 1000, "late")).resolves.toBe(7);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("failureText", () => {
  it("caps at 500 and strips line breaks", () => {
    const t = failureText(new Error("a\nb\r\n" + "x".repeat(600)));
    expect(t.length).toBe(500);
    expect(t).not.toMatch(/[\r\n]/);
  });
  it("uses a thrown string as is", () => { expect(failureText("nope")).toBe("nope"); });
});
