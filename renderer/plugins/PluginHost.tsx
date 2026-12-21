import { useEffect } from "react";
import { pluginStores, pluginsApi } from "../hooks/usePlugins";
import { useLatest } from "../hooks/useLatest";
import { useShell } from "../shell/ShellContext";
import { finishPluginActivation } from "../shell/registry/appRegistry";
import { createContextFactory, type ShellBridge } from "./context";
import { loadPlugin, removeStyles } from "./loader";
import { createRunner } from "./runner";
import { ACTIVATE_TIMEOUT_MS } from "./runtimeModel";
import { setRunStatus } from "./runtimeStore";

/** Mounted once inside ShellProvider: runs the enabled code plugins and follows the plugin list and state. */
export function PluginHost(): null {
  const shell = useShell();
  const latest = useLatest(shell);

  useEffect(() => {
    const bridge: ShellBridge = {
      toast: (kind, message) => latest.current.toast(kind, message),
      confirm: (o) => latest.current.confirm(o),
      navigate: async (to) => {
        const s = latest.current;
        if (to === "home") s.navigate({ type: "home" });
        else if (to === "settings") s.navigate({ type: "settings" });
        else if (to && typeof to.app === "string") s.navigate({ type: "open", appId: to.app, recordId: to.record });
        else return false;
        return true;
      },
    };
    const runner = createRunner({
      load: loadPlugin,
      unloadStyles: removeStyles,
      makeContext: createContextFactory(bridge),
      report: pluginsApi.activation,
      status: setRunStatus,
      settled: finishPluginActivation,
      now: () => performance.now(),
      timeoutMs: ACTIVATE_TIMEOUT_MS,
      log: (message) => { void window.app.invoke("log:write", "warn", message.slice(0, 500)).catch(() => {}); },
    });
    // Nothing runs until both the list and the state have really loaded: the initial state says "restricted".
    const apply = (): void => {
      const list = pluginStores.list.getSnapshot();
      const state = pluginStores.state.getSnapshot();
      if (list.status === "loading" || state.status === "loading") return;
      runner.update(list.value, state.value);
    };
    const offs = [pluginStores.list.subscribe(apply), pluginStores.state.subscribe(apply)];
    apply();
    return () => {
      for (const off of offs) off();
      void runner.stopAll();
    };
  }, [latest]);

  return null;
}
