import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const registry = vi.hoisted(() => ({
  registerPluginScreen: vi.fn(() => () => {}),
  registerPluginCommand: vi.fn(() => () => {}),
  registerSettingsSection: vi.fn(() => () => {}),
  droppedKeysOf: vi.fn(() => [] as string[]),
}));
vi.mock("../../renderer/shell/registry/appRegistry", () => registry);
vi.mock("../../renderer/hooks/usePlugins", () => ({ pluginsApi: { dataGet: vi.fn(), dataSet: vi.fn() } }));

import { createContextFactory } from "../../renderer/plugins/context";
import { createRunner, type PluginModule, type RunnerDeps } from "../../renderer/plugins/runner";
import { createDisposers } from "../../renderer/plugins/runtimeModel";
import type { RunStatus } from "../../renderer/plugins/runtimeStore";
import type { PluginsState, PluginView } from "../../shared/plugins/view";

const view = (id: string, o: Partial<PluginView> = {}): PluginView => ({
  id, name: id.toUpperCase(), version: "1.0.0", author: "A", description: "", kind: "code", enabled: true, source: "folder",
  state: "ok", reason: "", lastError: "", themes: [], hasAuthorUrl: false, hasMainPart: true, installedAt: 1, ...o,
});
const open: PluginsState = { restricted: false, safeMode: false };
const flush = async (): Promise<void> => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

interface Rig {
  deps: RunnerDeps; reports: string[]; calls: string[]; statuses: Record<string, RunStatus | null>;
  modules: Record<string, PluginModule>; loads: [string, number][]; settled: Mock<() => void>;
  ctxs: Record<string, { add(fn: () => void): void; closed: boolean }>;
}

function rig(modules: Record<string, PluginModule>): Rig {
  const r: Rig = { reports: [], calls: [], statuses: {}, modules, loads: [], settled: vi.fn(), ctxs: {} } as unknown as Rig;
  r.deps = {
    load: async (id, stamp) => {
      r.loads.push([id, stamp]);
      const m = modules[id];
      if (!m) throw new Error("Could not load main.js.");
      return m;
    },
    unloadStyles: (id) => { r.calls.push(`styles-off:${id}`); },
    makeContext: (v, d) => { r.ctxs[v.id] = d; return { id: v.id, disposers: d }; },
    report: async (id, rep, msg) => { r.reports.push(rep === "failed" ? `${id}:failed:${msg}` : `${id}:${rep}`); },
    status: (id, s) => { r.statuses[id] = s; },
    settled: () => { r.settled(); },
    now: () => Date.now(),
    timeoutMs: 10_000,
    log: (m) => { r.calls.push(`log:${m}`); },
  };
  return r;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe("runner", () => {
  it("activates in id order, one at a time", async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => { release = res; });
    const r = rig({ a: { activate: () => gate }, b: { activate: () => {} } });
    createRunner(r.deps).update([view("b"), view("a")], open);
    await flush();
    expect(r.loads.map((l) => l[0])).toEqual(["a"]);
    expect(r.reports).toEqual(["a:start"]);
    release();
    await flush();
    expect(r.reports).toEqual(["a:start", "a:ok", "b:start", "b:ok"]);
    expect(r.statuses.a).toMatchObject({ phase: "active" });
  });

  it("activate that throws: undone, reported, next still runs", async () => {
    const undone: string[] = [];
    const r = rig({
      a: { activate: (ctx) => { const c = ctx as { disposers: { add(f: () => void): void } }; c.disposers.add(() => undone.push("1")); c.disposers.add(() => undone.push("2")); throw new Error("bad"); } },
      b: { activate: () => {} },
    });
    createRunner(r.deps).update([view("a"), view("b")], open);
    await flush();
    expect(undone).toEqual(["2", "1"]);
    expect(r.reports).toEqual(["a:start", "a:failed:bad", "b:start", "b:ok"]);
    expect(r.statuses.a).toEqual({ phase: "failed", error: "bad" });
    expect(r.calls).toContain("styles-off:a");
  });

  it("activate that rejects", async () => {
    const r = rig({ a: { activate: () => Promise.reject(new Error("nope")) }, b: { activate: () => {} } });
    createRunner(r.deps).update([view("a"), view("b")], open);
    await flush();
    expect(r.reports).toEqual(["a:start", "a:failed:nope", "b:start", "b:ok"]);
  });

  it("activate that never resolves: stopped at 10 s", async () => {
    let finish!: () => void;
    const hang = new Promise<void>((res) => { finish = res; });
    const r = rig({ a: { activate: (ctx) => { (ctx as { disposers: { add(f: () => void): void } }).disposers.add(() => r.calls.push("undone")); return hang; } }, b: { activate: () => {} } });
    createRunner(r.deps).update([view("a"), view("b")], open);
    await flush();
    expect(r.reports).toEqual(["a:start"]);
    await vi.advanceTimersByTimeAsync(10_000);
    await flush();
    expect(r.reports[1]).toMatch(/^a:failed:This plugin took more than 10 seconds/);
    expect(r.calls).toContain("undone");
    expect(r.reports.slice(2)).toEqual(["b:start", "b:ok"]);
    finish();
    await flush();
    expect(r.ctxs.a.closed).toBe(true);
  });

  it("deactivate is called on stop and its error does not block disposal", async () => {
    const r = rig({ a: { activate: (ctx) => { (ctx as { disposers: { add(f: () => void): void } }).disposers.add(() => r.calls.push("disposed")); }, deactivate: () => { r.calls.push("deactivate"); throw new Error("x"); } } });
    const run = createRunner(r.deps);
    run.update([view("a")], open);
    await flush();
    await run.stopAll();
    expect(r.calls.filter((c) => !c.startsWith("log:"))).toEqual(["deactivate", "disposed", "styles-off:a"]);
    expect(r.calls.some((c) => c.startsWith("log:a: deactivate failed"))).toBe(true);
  });

  it("disable stops it without a restart", async () => {
    const r = rig({ a: { activate: (ctx) => { (ctx as { disposers: { add(f: () => void): void } }).disposers.add(() => r.calls.push("disposed")); }, deactivate: () => { r.calls.push("deactivate"); } } });
    const run = createRunner(r.deps);
    run.update([view("a")], open);
    await flush();
    run.update([view("a", { enabled: false })], open);
    await flush();
    expect(r.calls).toEqual(["deactivate", "disposed", "styles-off:a"]);
    expect(r.statuses.a).toBeNull();
    expect(r.reports.some((x) => x.includes("failed"))).toBe(false);
  });

  it("update with a new installedAt stops and restarts with the new stamp", async () => {
    const r = rig({ a: { activate: () => {}, deactivate: () => { r.calls.push("deactivate"); } } });
    const run = createRunner(r.deps);
    run.update([view("a", { installedAt: 1 })], open);
    await flush();
    run.update([view("a", { installedAt: 2 })], open);
    await flush();
    expect(r.loads).toEqual([["a", 1], ["a", 2]]);
    expect(r.calls.indexOf("deactivate")).toBeGreaterThan(-1);
    expect(r.reports).toEqual(["a:start", "a:ok", "a:start", "a:ok"]);
  });

  it("restricted on stops every code plugin", async () => {
    const r = rig({ a: { activate: () => {}, deactivate: () => { r.calls.push("deactivate:a"); } }, b: { activate: () => {}, deactivate: () => { r.calls.push("deactivate:b"); } } });
    const run = createRunner(r.deps);
    run.update([view("a"), view("b")], open);
    await flush();
    run.update([view("a"), view("b")], { restricted: true, safeMode: false });
    await flush();
    expect(r.calls.filter((c) => c.startsWith("deactivate"))).toEqual(["deactivate:a", "deactivate:b"]);
    expect(r.statuses.a).toBeNull();
  });

  it("safe mode starts nothing", async () => {
    const r = rig({ a: { activate: () => {} } });
    createRunner(r.deps).update([view("a")], { restricted: false, safeMode: true });
    await flush();
    expect(r.loads).toEqual([]);
    expect(r.reports).toEqual([]);
  });

  it("settled is called once, after the first pass", async () => {
    const r = rig({ a: { activate: () => {} }, b: { activate: () => {} } });
    const run = createRunner(r.deps);
    run.update([view("a"), view("b")], open);
    await flush();
    expect(r.settled).toHaveBeenCalledTimes(1);
    expect(r.reports.at(-1)).toBe("b:ok");
    run.update([view("a")], open);
    await flush();
    expect(r.settled).toHaveBeenCalledTimes(1);
  });

  it("settled fires on an empty list and with restricted mode on", async () => {
    const r1 = rig({});
    createRunner(r1.deps).update([], open);
    await flush();
    expect(r1.settled).toHaveBeenCalledTimes(1);
    const r2 = rig({ a: { activate: () => {} } });
    createRunner(r2.deps).update([view("a")], { restricted: true, safeMode: false });
    await flush();
    expect(r2.settled).toHaveBeenCalledTimes(1);
  });

  it("a load failure (404, syntax error) is a failed activation", async () => {
    const r = rig({ b: { activate: () => {} } });
    createRunner(r.deps).update([view("a"), view("b")], open);
    await flush();
    expect(r.reports).toEqual(["a:start", "a:failed:Could not load main.js.", "b:start", "b:ok"]);
  });

  it("a missing activate export is a failed activation", async () => {
    const r = rig({ a: {} as PluginModule });
    createRunner(r.deps).update([view("a")], open);
    await flush();
    expect(r.reports).toEqual(["a:start", "a:failed:main.js does not export an activate function."]);
  });

  it("an update that arrives mid-activation waits", async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => { release = res; });
    const r = rig({ a: { activate: () => gate, deactivate: () => { r.calls.push("deactivate"); } } });
    const run = createRunner(r.deps);
    run.update([view("a")], open);
    await flush();
    run.update([view("a", { enabled: false })], open);
    await flush();
    expect(r.calls).toEqual([]);
    release();
    await flush();
    expect(r.reports).toEqual(["a:start", "a:ok"]);
    expect(r.calls).toEqual(["deactivate", "styles-off:a"]);
  });
});

describe("the context", () => {
  const bridge = { toast: vi.fn(), confirm: vi.fn(async () => true), navigate: vi.fn(async () => true) };
  const make = () => {
    const d = createDisposers();
    const notes = { droppedKeys: [] as string[] };
    return { d, ctx: createContextFactory(bridge)(view("hello"), d, notes) };
  };
  const screen = { name: "Hello", icon: "code", summary: "Says hello", component: () => null };

  it("one screen per plugin", () => {
    const { ctx } = make();
    ctx.screens.register(screen);
    expect(() => ctx.screens.register(screen)).toThrow("A plugin can add one screen in this version.");
    expect(registry.registerPluginScreen).toHaveBeenCalledTimes(1);
  });

  it("registrations are undone with the plugin, and a stopped ctx does nothing", () => {
    const undo = vi.fn();
    registry.registerPluginCommand.mockReturnValueOnce(undo);
    const { d, ctx } = make();
    ctx.commands.register({ id: "go", label: "Go", run: () => {} });
    d.disposeAll();
    expect(undo).toHaveBeenCalledTimes(1);
    registry.registerPluginCommand.mockClear();
    expect(() => ctx.commands.register({ id: "again", label: "Again", run: () => {} })).not.toThrow();
    expect(() => ctx.screens.register(screen)).not.toThrow();
    ctx.shell.toast("info", "late");
    expect(registry.registerPluginCommand).not.toHaveBeenCalled();
    expect(bridge.toast).not.toHaveBeenCalled();
  });

  it("registers commands without keys, under the plugin's owner, and wraps components", () => {
    const { ctx } = make();
    ctx.commands.register({ id: "go", label: "Go", run: () => {}, keys: ["g"] } as never);
    const [owner, def] = registry.registerPluginCommand.mock.calls[0] as unknown as [{ id: string; name: string }, Record<string, unknown>];
    expect(owner).toEqual({ id: "hello", name: "HELLO" });
    expect(Object.keys(def).sort()).toEqual(["id", "label", "run"]);
    ctx.screens.register(screen);
    const sdef = registry.registerPluginScreen.mock.calls[0] as unknown as [unknown, { component: unknown }];
    expect(sdef[1].component).not.toBe(screen.component);
  });
});
