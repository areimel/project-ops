// Starts and stops code plugins. No React and no window: everything it touches is injected, so tests use fakes.
import type { ActivationReport, PluginsState, PluginView } from "../../shared/plugins/view";
import { createDisposers, failureText, planChanges, runList, withTimeout, type Disposers } from "./runtimeModel";
import type { RunStatus } from "./runtimeStore";

export interface PluginModule { activate(ctx: unknown): unknown; deactivate?(): unknown }

export interface RunnerDeps {
  load(id: string, stamp: number): Promise<PluginModule>;
  unloadStyles(id: string): void;
  makeContext(view: PluginView, disposers: Disposers, notes: { droppedKeys: string[] }): unknown;
  report(id: string, r: ActivationReport, message: string): Promise<void>;
  status(id: string, s: RunStatus | null): void;
  /** Called once, after the first pass has finished (also when nothing activated). */
  settled(): void;
  now(): number;
  timeoutMs: number;
  log(message: string): void;
}

export interface Runner {
  update(list: readonly PluginView[], state: PluginsState): void;
  stopAll(): Promise<void>;
}

interface Running { id: string; stamp: number; disposers: Disposers; module: PluginModule | null }

export function createRunner(deps: RunnerDeps): Runner {
  const running = new Map<string, Running>();
  let latest: { list: readonly PluginView[]; state: PluginsState } | null = null;
  let dirty = false;
  let loop: Promise<void> | null = null;
  let settledDone = false;
  let stopped = false;

  const report = async (id: string, r: ActivationReport, message: string): Promise<void> => {
    try { await deps.report(id, r, message); } catch (e) { deps.log(`${id}: could not report ${r}: ${failureText(e)}`); }
  };

  async function stopOne(id: string): Promise<void> {
    const entry = running.get(id);
    if (!entry) return;
    running.delete(id);
    try {
      if (entry.module?.deactivate) {
        await withTimeout(Promise.resolve().then(() => entry.module?.deactivate?.()), deps.timeoutMs, "deactivate took too long");
      }
    } catch (e) { deps.log(`${id}: deactivate failed: ${failureText(e)}`); }
    for (const m of entry.disposers.disposeAll()) deps.log(`${id}: cleanup failed: ${m}`);
    deps.unloadStyles(id);
    deps.status(id, null);
  }

  async function startOne(view: PluginView, stamp: number): Promise<void> {
    const id = view.id;
    const disposers = createDisposers();
    const entry: Running = { id, stamp, disposers, module: null };
    const notes = { droppedKeys: [] as string[] };
    running.set(id, entry);
    deps.status(id, { phase: "starting" });
    await report(id, "start", "");
    const t0 = deps.now();
    const seconds = Math.round(deps.timeoutMs / 1000);
    try {
      await withTimeout((async () => {
        const mod = await deps.load(id, stamp);
        if (disposers.closed) return;
        if (typeof mod?.activate !== "function") throw new Error("main.js does not export an activate function.");
        entry.module = mod;
        await mod.activate(deps.makeContext(view, disposers, notes));
      })(), deps.timeoutMs, `This plugin took more than ${seconds} seconds to start, so it was stopped.`);
      deps.status(id, { phase: "active", ms: Math.max(0, deps.now() - t0), droppedKeys: notes.droppedKeys });
      await report(id, "ok", "");
    } catch (e) {
      const message = failureText(e);
      running.delete(id);
      for (const m of disposers.disposeAll()) deps.log(`${id}: cleanup failed: ${m}`);
      deps.unloadStyles(id);
      deps.status(id, { phase: "failed", error: message });
      await report(id, "failed", message);
    }
  }

  async function pass(): Promise<void> {
    if (!latest) return;
    const { list, state } = latest;
    const wanted = runList(list, state);
    const plan = planChanges([...running.values()].map((r) => ({ id: r.id, stamp: r.stamp })), wanted);
    for (const id of plan.stop) await stopOne(id);
    for (const id of plan.start) {
      if (dirty || stopped) return;          // the list changed: plan again
      const view = list.find((v) => v.id === id);
      const w = wanted.find((x) => x.id === id);
      if (view && w) await startOne(view, w.stamp);
    }
  }

  async function run(): Promise<void> {
    try {
      while (dirty && !stopped) {
        dirty = false;
        try { await pass(); } catch (e) { deps.log(`plugin pass failed: ${failureText(e)}`); }
      }
    } finally {
      if (!settledDone) { settledDone = true; try { deps.settled(); } catch (e) { deps.log(failureText(e)); } }
    }
  }

  return {
    update(list, state) {
      if (stopped) return;
      latest = { list, state };
      dirty = true;
      if (!loop) loop = run().finally(() => { loop = null; });
    },
    async stopAll() {
      stopped = true;
      dirty = false;
      if (loop) await loop;
      for (const id of [...running.keys()]) await stopOne(id);
    },
  };
}
