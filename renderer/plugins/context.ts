// Builds the `ctx` a plugin receives. Everything it registers is tied to the plugin's disposer stack, and a
// call on a stopped plugin's ctx does nothing. A plugin can only name its own id: it is closed over here.
import * as React from "react";
import { createElement, type ComponentType } from "react";
import { PLUGIN_API_VERSION } from "../../shared/plugins/limits";
import type { PluginView } from "../../shared/plugins/view";
import type { PluginContext, PluginScreen, ShellNavigateTarget } from "../../plugin-api/index";
import { pluginsApi } from "../hooks/usePlugins";
import { registerPluginCommand, registerPluginScreen, registerSettingsSection, droppedKeysOf } from "../shell/registry/appRegistry";
import { CREDITS } from "../utils/credits";
import { errorMessage } from "../utils/errorMessage";
import { createPluginAi } from "./aiBridge";
import { toPluginProject, toPluginTask } from "./apiModel";
import { PluginBoundary } from "./PluginBoundary";
import type { Disposers } from "./runtimeModel";
import { uiKit } from "./uiKit";

export interface ShellBridge {
  toast(kind: "info" | "success" | "error", message: string): void;
  confirm(o: { title: string; body?: string; confirmLabel: string; danger?: boolean }): Promise<boolean>;
  navigate(to: ShellNavigateTarget): Promise<boolean>;
}

const KINDS = ["info", "success", "error"] as const;

function boundary(name: string, Inner: ComponentType): ComponentType {
  return function PluginPart() { return createElement(PluginBoundary, { pluginName: name }, createElement(Inner)); };
}

function need(ok: boolean, message: string): void { if (!ok) throw new Error(message); }

export function createContextFactory(shell: ShellBridge) {
  return (view: PluginView, disposers: Disposers, notes: { droppedKeys: string[] }): PluginContext => {
    const owner = { id: view.id, name: view.name };
    let hasScreen = false;
    const live = (): boolean => !disposers.closed;
    const noop = (): void => {};

    /** Ties an undo to the plugin; the returned function undoes now and forgets it. */
    const track = (undo: () => void): (() => void) => {
      const forget = disposers.add(undo);
      return () => { forget(); undo(); };
    };

    const listing = <V, T>(listChannel: "projects:list" | "tasks:list", pushChannel: "projects:changed" | "tasks:changed", map: (v: V) => T) => ({
      list: async (): Promise<T[]> => (live() ? ((await window.app.invoke(listChannel)) as unknown as V[]).map(map) : []),
      onChange: (cb: (list: T[]) => void): (() => void) => {
        need(typeof cb === "function", "onChange needs a function.");
        if (!live()) return noop;
        const off = window.app.on(pushChannel, (list) => {
          if (!live()) return;
          try { cb((list as unknown as V[]).map(map)); } catch (e) { console.error(`${owner.id}: ${errorMessage(e)}`); }
        });
        return track(off);
      },
    });

    const ctx = {
      plugin: { id: view.id, version: view.version },
      app: { version: CREDITS.version, apiVersion: PLUGIN_API_VERSION },
      React,
      ui: uiKit,
      screens: {
        register(def: PluginScreen): () => void {
          if (!live()) return noop;
          need(typeof def === "object" && def !== null, "A screen needs a definition object.");
          need(!hasScreen, "A plugin can add one screen in this version.");
          need(typeof def.component === "function" || (typeof def.component === "object" && def.component !== null), "A screen needs a component.");
          const undo = registerPluginScreen(owner, { ...def, component: boundary(owner.name, def.component) });
          hasScreen = true;
          notes.droppedKeys = droppedKeysOf(owner.id);
          return track(() => { hasScreen = false; undo(); });
        },
      },
      commands: {
        register(def: { id: string; label: string; run(): void }): () => void {
          if (!live()) return noop;
          need(typeof def === "object" && def !== null && typeof def.run === "function", "A command needs an id, a label and a run function.");
          const run = def.run;
          return track(registerPluginCommand(owner, { id: def.id, label: def.label, run: () => { if (live()) run(); } }));
        },
      },
      settings: {
        registerSection(def: { title: string; component: ComponentType }): () => void {
          if (!live()) return noop;
          need(typeof def === "object" && def !== null && def.component != null, "A settings section needs a title and a component.");
          return track(registerSettingsSection(owner, { title: def.title, component: boundary(owner.name, def.component) }));
        },
      },
      data: {
        load: (): Promise<unknown> => (live() ? pluginsApi.dataGet(owner.id) : Promise.resolve(null)),
        save: (value: unknown): Promise<void> => (live() ? pluginsApi.dataSet(owner.id, value) : Promise.resolve()),
      },
      shell: {
        toast(kind: "info" | "success" | "error", message: string): void {
          if (!live()) return;
          shell.toast(KINDS.includes(kind) ? kind : "info", String(message).slice(0, 300));
        },
        confirm: (o: { title: string; body?: string; confirmLabel: string; danger?: boolean }): Promise<boolean> =>
          (live() ? shell.confirm(o) : Promise.resolve(false)),
        navigate: (to: ShellNavigateTarget): Promise<boolean> => (live() ? shell.navigate(to) : Promise.resolve(false)),
      },
      projects: listing("projects:list", "projects:changed", toPluginProject),
      tasks: listing("tasks:list", "tasks:changed", toPluginTask),
      ai: createPluginAi(owner.id, disposers),
      onDispose(fn: () => void): () => void {
        need(typeof fn === "function", "onDispose needs a function.");
        if (!live()) return noop;
        return disposers.add(fn);
      },
    } satisfies PluginContext;
    return Object.freeze(ctx);
  };
}
