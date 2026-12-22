import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import {
  droppedKeysOf, finishPluginActivation, getApps, getPluginCommands, getPluginSettingsSections, isActivationFinished,
  registerPluginCommand, registerPluginScreen, registerSettingsSection, resetRegistry, subscribeApps,
} from "../renderer/shell/registry/appRegistry";

const C: ComponentType = () => null;
const run = () => {};
const owner = { id: "hello", name: "Hello" };
const def = () => ({ name: "Hello", icon: "package", summary: "s", component: C,
  commands: [{ id: "help", label: "Help", keys: ["?"], run }] });

beforeEach(() => {
  // The settings store loads through window.app when the first listener subscribes; stub it (no DOM here).
  vi.stubGlobal("window", { app: { invoke: () => new Promise(() => {}), on: () => () => {} } });
  resetRegistry();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("appRegistry", () => {
  it("starts with the built-ins and keeps the snapshot stable", () => {
    const a = getApps();
    expect(a.map((x) => x.id)).toEqual(["dashboard", "projects", "tasks", "resources", "styleguide"]);
    expect(getApps()).toBe(a);
  });
  it("adds a plugin screen before the dev apps and undoes it", () => {
    const before = getApps();
    const undo = registerPluginScreen(owner, def());
    const after = getApps();
    expect(after).not.toBe(before);
    expect(after.map((x) => x.id)).toEqual(["dashboard", "projects", "tasks", "resources", "hello", "styleguide"]);
    expect(droppedKeysOf("hello")).toEqual(["?"]);
    undo(); undo();
    expect(getApps().map((x) => x.id)).not.toContain("hello");
    expect(droppedKeysOf("hello")).toEqual([]);
  });
  it("refuses a second screen and a taken id", () => {
    registerPluginScreen(owner, def());
    expect(() => registerPluginScreen(owner, def())).toThrow("This plugin already has a screen.");
    expect(() => registerPluginScreen({ id: "tasks", name: "Tasks" }, def())).toThrow();
  });
  it("registers global commands and settings sections", () => {
    const u1 = registerPluginCommand(owner, { id: "ping", label: "Ping", run });
    const u2 = registerSettingsSection(owner, { title: "Hello", component: C });
    expect(getPluginCommands().map((c) => c.id)).toEqual(["hello.ping"]);
    expect(getPluginSettingsSections()).toEqual([{ pluginId: "hello", pluginName: owner.name, title: "Hello", component: C }]);
    u1(); u2();
    expect(getPluginCommands()).toEqual([]);
    expect(getPluginSettingsSections()).toEqual([]);
  });
  it("caps global commands per plugin", () => {
    for (let i = 0; i < 30; i++) registerPluginCommand(owner, { id: `c${i}`, label: "C", run });
    expect(() => registerPluginCommand(owner, { id: "c30", label: "C", run })).toThrow();
  });
  it("tells listeners once when activation finishes", () => {
    const cb = vi.fn();
    const off = subscribeApps(cb);
    expect(isActivationFinished()).toBe(false);
    finishPluginActivation();
    expect(isActivationFinished()).toBe(true);
    expect(cb).toHaveBeenCalledTimes(1);
    finishPluginActivation();
    expect(cb).toHaveBeenCalledTimes(1);
    off();
  });
});
