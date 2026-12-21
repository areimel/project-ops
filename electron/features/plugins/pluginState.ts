// Plugin state in main: the last scan, safe mode and the change listeners. No electron import and no window.ts,
// so window.ts and the settings store can read plugins without an import cycle.
import { safeModeFrom } from "./pluginRulesCore";
import type { PluginEntry } from "./pluginScanCore";

let entries: readonly PluginEntry[] = [];
let scanned = false;
let safe: boolean | null = null;
const listeners = new Set<() => void>();

/** Safe mode comes from `--safe-mode` or `APP_SAFE_MODE=1`; decided on first ask and kept for the run. */
export function isSafeMode(): boolean {
  if (safe === null) safe = safeModeFrom(process.argv, process.env);
  return safe;
}

export const getEntries = (): readonly PluginEntry[] => entries;
export const hasScanned = (): boolean => scanned;

export function setEntries(next: readonly PluginEntry[]): void {
  entries = next;
  scanned = true;
}

/** Called after every snapshot or row change. Returns the function that removes the listener. */
export function onPluginsChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function firePluginsChanged(): void {
  for (const cb of [...listeners]) {
    try { cb(); } catch { /* one listener must not stop the others */ }
  }
}

/** Test seam. */
export function resetPluginState(): void {
  entries = [];
  scanned = false;
  safe = null;
  listeners.clear();
}
