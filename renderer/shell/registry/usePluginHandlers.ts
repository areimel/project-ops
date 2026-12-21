import { useEffect } from "react";
import type { AppDefinition } from "../../apps/types";
import { fire } from "../ipcSafe";
import type { HandlerRegistry } from "../handlerRegistry";
import { pluginHandlers } from "./registryModel";

type Runnable = { id: string; label: string; run?: () => void };

/**
 * Registers the `run` functions of a plugin screen's commands (while it shows) and of the global plugin commands.
 * Built-in commands never carry `run`, so this layer is plugin-only. A throw is toasted and logged, never raised.
 */
export function usePluginHandlers(
  registry: HandlerRegistry, app: AppDefinition | null, pluginCommands: readonly Runnable[],
  toast: (kind: "error", message: string) => void,
): void {
  useEffect(() => {
    const own: Runnable[] = app?.plugin ? [...(app.commands ?? [])] : [];
    const all = [...own, ...pluginCommands];
    const onError = (id: string, e: unknown) => {
      const label = all.find((c) => c.id === id)?.label ?? id;
      const message = e instanceof Error ? e.message : String(e);
      toast("error", `${label} failed: ${message}`);
      fire(() => window.app.invoke("log:write", "error", `${id}: ${e instanceof Error ? e.stack ?? message : message}`.slice(0, 2000)), "Writing the log");
    };
    return registry.register(pluginHandlers(all, onError));
  }, [registry, app, pluginCommands, toast]);
}
