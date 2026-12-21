import { describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import type { AppDefinition } from "../renderer/apps/types";
import {
  MAX_APPS, orderPluginScreens, pluginHandlers, toPluginApp, toPluginCommand, visibleApps, type PluginScreenEntry,
} from "../renderer/shell/registry/registryModel";

const C: ComponentType = () => null;
const run = () => {};
const owner = { id: "hello", name: "Hello" };
const screen = (over: Record<string, unknown> = {}) => ({ name: "Hello", icon: "nope", summary: "s", component: C, ...over });
const app = (id: string, extra: Partial<AppDefinition> = {}): AppDefinition => ({ id, name: id, icon: "kanban", summary: "s", component: C, ...extra });

describe("toPluginApp", () => {
  it("builds the app, falls back to the default icon and drops shell keys", () => {
    const { app: a, droppedKeys } = toPluginApp(owner, screen({
      commands: [{ id: "say", label: "Say hi", keys: ["s"], run }, { id: "help", label: "Help", keys: ["?"], run }],
    }));
    expect(a.id).toBe("hello");
    expect(a.plugin).toBe("hello");
    expect(a.icon).toBe("package");
    expect(a.commands?.map((c) => c.id)).toEqual(["hello.say", "hello.help"]);
    expect(a.commands?.[0].keys).toEqual(["s"]);
    expect(a.commands?.[1].keys).toBeUndefined();
    for (const c of a.commands ?? []) { expect(c.group).toBe("Hello"); expect(c.menu).toBe(false); }
    expect(droppedKeys).toEqual(["?"]);
  });
  it("drops chords and repeated keys, keeps a known icon", () => {
    const { app: a, droppedKeys } = toPluginApp(owner, screen({
      icon: "kanban",
      commands: [{ id: "a", label: "A", keys: ["Ctrl+s"], run }, { id: "b", label: "B", keys: ["x"], run }, { id: "c", label: "C", keys: ["x"], run }],
    }));
    expect(a.icon).toBe("kanban");
    expect(a.commands?.map((c) => c.keys)).toEqual([undefined, ["x"], undefined]);
    expect(droppedKeys).toEqual(["Ctrl+s", "x"]);
  });
  it("throws owner-readable errors for bad input", () => {
    expect(() => toPluginApp(owner, screen({ name: "" }))).toThrow(/Hello/);
    expect(() => toPluginApp(owner, screen({ name: "x".repeat(61) }))).toThrow();
    expect(() => toPluginApp(owner, screen({ summary: "" }))).toThrow();
    const cmd = (id: string, label = "L") => ({ id, label, run });
    expect(() => toPluginApp(owner, screen({ commands: [cmd("bad id")] }))).toThrow(/command id/);
    expect(() => toPluginApp(owner, screen({ commands: [cmd("a", "")] }))).toThrow();
    expect(() => toPluginApp(owner, screen({ commands: [cmd("a", "x".repeat(61))] }))).toThrow();
    expect(() => toPluginApp(owner, screen({ commands: [cmd("a"), cmd("a")] }))).toThrow();
    expect(() => toPluginApp(owner, screen({ commands: Array.from({ length: 31 }, (_, i) => cmd(`c${i}`)) }))).toThrow();
  });
});

describe("toPluginCommand", () => {
  it("builds a palette-only global command", () => {
    const c = toPluginCommand(owner, { id: "ping", label: "Ping", run });
    expect(c).toMatchObject({ id: "hello.ping", group: "Hello", menu: false, pluginId: "hello" });
    expect(c.keys).toBeUndefined();
    expect(() => toPluginCommand(owner, { id: "bad id", label: "Ping", run })).toThrow();
  });
});

describe("orderPluginScreens", () => {
  const entry = (name: string, seq: number): PluginScreenEntry =>
    ({ owner: { id: name.toLowerCase(), name }, seq, app: app(name.toLowerCase()), droppedKeys: [] });
  it("sorts by plugin name, then registration order", () => {
    expect(orderPluginScreens([entry("Zed", 0), entry("alpha", 1)]).map((a) => a.id)).toEqual(["alpha", "zed"]);
    const a = entry("Same", 0); const b = { ...entry("same", 1), app: app("other") };
    expect(orderPluginScreens([b, a]).map((x) => x.id)).toEqual(["same", "other"]);
  });
});

describe("visibleApps", () => {
  const base = [app("a"), app("b", { feature: "tasks" }), app("c", { commands: [
    { id: "c.x", label: "X", group: "C" }, { id: "c.y", label: "Y", group: "C", feature: "news" }] })];
  const dev = [app("dev")];
  const p = app("p");
  it("orders base, plugin, dev and applies features", () => {
    expect(visibleApps(base, dev, () => true, [p]).map((x) => x.id)).toEqual(["a", "b", "c", "p", "dev"]);
    const off = visibleApps(base, dev, (id) => id !== "tasks" && id !== "news", [p]);
    expect(off.map((x) => x.id)).toEqual(["a", "c", "p", "dev"]);
    expect(off[1].commands?.map((c) => c.id)).toEqual(["c.x"]);
  });
  it("cuts plugin screens, never base or dev, at MAX_APPS", () => {
    const many = Array.from({ length: MAX_APPS + 5 }, (_, i) => app(`p${i}`));
    const out = visibleApps(base, dev, () => true, many);
    expect(out.length).toBe(MAX_APPS);
    expect(out[0].id).toBe("a");
    expect(out[out.length - 1].id).toBe("dev");
  });
});

describe("pluginHandlers", () => {
  it("keeps commands with a run and contains their errors", () => {
    const onError = vi.fn();
    const h = pluginHandlers([{ id: "a.x", run: () => { throw new Error("boom"); } }, { id: "a.y" }], onError);
    expect(Object.keys(h)).toEqual(["a.x"]);
    expect(() => h["a.x"]()).not.toThrow();
    expect(onError).toHaveBeenCalledWith("a.x", new Error("boom"));
  });
});
