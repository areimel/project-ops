export type Handlers = Record<string, () => void>;

/**
 * Live command handlers, from the shell and from whichever app is mounted. The newest registration for an id
 * wins. `table` is one object that is updated in place, so useShortcuts can hold on to it.
 */
export interface HandlerRegistry {
  register(handlers: Handlers): () => void;
  has(id: string): boolean;
  run(id: string): boolean;
  /** Run `id` now if it is registered, else run it once when a later register adds it (one pending id; a newer call replaces it). */
  runWhenReady(id: string): void;
  /** Drop the pending id, if any. */
  clearPending(): void;
  readonly table: Handlers;
}

export function createHandlerRegistry(): HandlerRegistry {
  const layers: Handlers[] = [];
  const table: Handlers = {};
  let pending: string | null = null;
  const rebuild = () => {
    for (const k of Object.keys(table)) delete table[k];
    for (const layer of layers) Object.assign(table, layer);
  };
  const run = (id: string): boolean => {
    const h = Object.hasOwn(table, id) ? table[id] : undefined;
    if (!h) return false;
    h();
    return true;
  };
  return {
    table,
    register(handlers) {
      const layer = { ...handlers };
      layers.push(layer);
      rebuild();
      if (pending !== null && Object.hasOwn(table, pending)) {
        const id = pending;
        pending = null;
        run(id);
      }
      return () => {
        const i = layers.indexOf(layer);
        if (i >= 0) layers.splice(i, 1);
        rebuild();
      };
    },
    has: (id) => Object.hasOwn(table, id),
    run,
    runWhenReady(id) {
      if (Object.hasOwn(table, id)) {
        pending = null;
        run(id);
      } else {
        pending = id;
      }
    },
    clearPending() {
      pending = null;
    },
  };
}
