import { useSyncExternalStore } from "react";

export type RunStatus =
  | { phase: "starting" }
  | { phase: "active"; ms: number; droppedKeys: string[] }
  | { phase: "failed"; error: string };

let statuses: Readonly<Record<string, RunStatus>> = {};
const listeners = new Set<() => void>();

/** `null` forgets the plugin. The snapshot changes identity only on a change. */
export function setRunStatus(id: string, s: RunStatus | null): void {
  if (s === null) {
    if (!(id in statuses)) return;
    const { [id]: _gone, ...rest } = statuses;
    statuses = rest;
  } else {
    statuses = { ...statuses, [id]: s };
  }
  for (const cb of [...listeners]) cb();
}

export function getRunStatus(): Readonly<Record<string, RunStatus>> { return statuses; }

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function useRunStatus(): Readonly<Record<string, RunStatus>> {
  return useSyncExternalStore(subscribe, getRunStatus);
}
