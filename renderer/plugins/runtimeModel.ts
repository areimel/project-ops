import { PLUGIN_LIMITS } from "../../shared/plugins/manifest";
import type { PluginsState, PluginView } from "../../shared/plugins/view";
import { errorMessage } from "../utils/errorMessage";

export const ACTIVATE_TIMEOUT_MS = 10_000;

export interface Disposers { add(fn: () => void): () => void; disposeAll(): string[]; readonly closed: boolean }

/** What one plugin registered, undone in reverse order. Adding after close runs the function at once. */
export function createDisposers(): Disposers {
  let stack: (() => void)[] = [];
  let closed = false;
  return {
    get closed() { return closed; },
    add(fn) {
      if (closed) { try { fn(); } catch { /* a late registration is undone; nothing to report */ } return () => {}; }
      stack.push(fn);
      return () => { stack = stack.filter((f) => f !== fn); };
    },
    disposeAll() {
      closed = true;
      const errors: string[] = [];
      const todo = stack.reverse();
      stack = [];
      for (const fn of todo) {
        try { fn(); } catch (e) { errors.push(errorMessage(e)); }
      }
      return errors;
    },
  };
}

export function shouldRun(v: PluginView, s: PluginsState): boolean {
  return v.kind === "code" && v.enabled && v.state === "ok" && !s.restricted && !s.safeMode;
}

export function runList(list: readonly PluginView[], s: PluginsState): { id: string; stamp: number }[] {
  return list.filter((v) => shouldRun(v, s)).map((v) => ({ id: v.id, stamp: v.installedAt })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

type Entry = { id: string; stamp: number };

/** A changed stamp (an update) stops the plugin and starts it again. */
export function planChanges(running: readonly Entry[], wanted: readonly Entry[]): { stop: string[]; start: string[] } {
  const same = (a: Entry, b: readonly Entry[]): boolean => b.some((x) => x.id === a.id && x.stamp === a.stamp);
  const stop = running.filter((r) => !same(r, wanted)).map((r) => r.id);
  const start = wanted.filter((w) => !same(w, running)).map((w) => w.id).sort();
  return { stop, start };
}

export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e: unknown) => { clearTimeout(timer); reject(e instanceof Error ? e : new Error(String(e))); },
    );
  });
}

export function failureText(e: unknown): string {
  return errorMessage(e).replace(/[\r\n]+/g, " ").trim().slice(0, PLUGIN_LIMITS.errorText);
}
