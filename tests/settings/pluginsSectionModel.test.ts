import { describe, expect, it } from "vitest";
import type { CommunityPluginView, PluginsState, PluginView } from "../../shared/plugins/view";
import { communityAction, pluginRowModel, sortPlugins, switchedOffText, updatesText } from "../../renderer/settings/pluginsSectionModel";

const open: PluginsState = { restricted: false, safeMode: false };
const restricted: PluginsState = { restricted: true, safeMode: false };
const safe: PluginsState = { restricted: true, safeMode: true };

function plugin(over: Partial<PluginView> = {}): PluginView {
  return {
    id: "demo", name: "Demo", version: "1.0.0", author: "Someone", description: "", kind: "data", enabled: false,
    source: "folder", state: "ok", reason: "", lastError: "", themes: [], hasAuthorUrl: false, hasMainPart: false, installedAt: 1, ...over,
  };
}

function community(over: Partial<CommunityPluginView> = {}): CommunityPluginView {
  return {
    id: "demo", name: "Demo", author: "Someone", description: "", version: "1.0.0", kind: "data", state: "ok", reason: "",
    installedVersion: null, update: false, ...over,
  };
}

describe("pluginRowModel", () => {
  it("names the kind", () => {
    expect(pluginRowModel(plugin({ kind: "data" }), restricted, undefined).badge).toBe("Data only");
    expect(pluginRowModel(plugin({ kind: "code" }), open, undefined).badge).toBe("Runs code");
  });

  it("a code plugin under Restricted mode cannot be switched on", () => {
    const m = pluginRowModel(plugin({ kind: "code" }), restricted, undefined);
    expect(m.switchDisabled).toBe(true);
    expect(m.switchHint).toBe("Turn Restricted mode off to enable plugins that run code.");
    expect(pluginRowModel(plugin({ kind: "data" }), restricted, undefined).switchDisabled).toBe(false);
    expect(pluginRowModel(plugin({ kind: "code" }), open, undefined).switchDisabled).toBe(false);
  });

  it("a code plugin that is on can still be switched off under Restricted mode", () => {
    const m = pluginRowModel(plugin({ kind: "code", enabled: true }), restricted, undefined);
    expect(m.switchOn).toBe(true);
    expect(m.switchDisabled).toBe(false);
    expect(m.stateText).toBe("Restricted mode is on, so this plugin does not run.");
    expect(m.stateTone).toBe("muted");
  });

  it("safe mode disables every switch", () => {
    const m = pluginRowModel(plugin({ enabled: true }), safe, undefined);
    expect(m.switchDisabled).toBe(true);
    expect(m.switchHint).toBe("Safe mode is on for this run. Restart without it to change plugins.");
  });

  it("a damaged or incompatible plugin cannot be switched on", () => {
    expect(pluginRowModel(plugin({ state: "damaged", reason: "x" }), open, undefined).switchDisabled).toBe(true);
    expect(pluginRowModel(plugin({ state: "needs-app", reason: "x" }), open, undefined).switchDisabled).toBe(true);
    expect(pluginRowModel(plugin({ state: "damaged", reason: "x", enabled: true }), open, undefined).switchDisabled).toBe(false);
  });

  it("states its state in words", () => {
    const damaged = pluginRowModel(plugin({ state: "damaged", reason: "manifest.json is not valid JSON." }), open, undefined);
    expect(damaged.stateText).toBe("manifest.json is not valid JSON.");
    expect(damaged.stateTone).toBe("danger");
    const needs = pluginRowModel(plugin({ state: "needs-app", reason: "Needs Project Ops 0.14.0" }), open, undefined);
    expect(needs.stateText).toBe("Needs Project Ops 0.14.0");
    expect(needs.stateTone).toBe("muted");
    const err = pluginRowModel(plugin({ state: "needs-app", reason: "Needs Project Ops 0.14.0", lastError: "It threw." }), open, undefined);
    expect(err.stateText).toBe("It threw.");
    expect(err.stateTone).toBe("danger");
    expect(pluginRowModel(plugin(), open, undefined)).toMatchObject({ stateText: "", stateTone: null });
  });

  it("shows a failed run", () => {
    const m = pluginRowModel(plugin({ kind: "code", enabled: true }), open, { phase: "failed", error: "Broke." });
    expect(m.stateText).toBe("Broke.");
    expect(m.stateTone).toBe("danger");
  });

  it("sums the contrast warnings of every theme", () => {
    const t = (warnings: number) => ({ ref: "demo.a", name: "A", warnings });
    expect(pluginRowModel(plugin({ themes: [t(0)] }), open, undefined).warningsText).toBe("");
    expect(pluginRowModel(plugin({ themes: [t(1)] }), open, undefined).warningsText).toBe("1 contrast warning");
    expect(pluginRowModel(plugin({ themes: [t(1), t(1)] }), open, undefined).warningsText).toBe("2 contrast warnings");
  });

  it("notes a background part", () => {
    expect(pluginRowModel(plugin({ hasMainPart: true }), open, undefined).mainPartNote)
      .toBe("Its background part needs a later version of Project Ops.");
    expect(pluginRowModel(plugin(), open, undefined).mainPartNote).toBe("");
  });

  it("says how long activation took", () => {
    const p = plugin({ kind: "code", enabled: true });
    expect(pluginRowModel(p, open, { phase: "active", ms: 120, droppedKeys: [] }).timeText).toBe("Started in 120 ms");
    expect(pluginRowModel(p, open, { phase: "starting" }).timeText).toBe("Starting…");
    expect(pluginRowModel(p, open, undefined).timeText).toBe("");
  });

  it("says which keys were left off", () => {
    const p = plugin({ kind: "code", enabled: true });
    expect(pluginRowModel(p, open, { phase: "active", ms: 1, droppedKeys: ["n"] }).keysNote)
      .toBe("The key n is used by the app, so it was left off.");
    expect(pluginRowModel(p, open, { phase: "active", ms: 1, droppedKeys: ["n", "g"] }).keysNote)
      .toBe("The keys n and g are used by the app, so they were left off.");
    expect(pluginRowModel(p, open, { phase: "active", ms: 1, droppedKeys: [] }).keysNote).toBe("");
  });
});

describe("communityAction", () => {
  it("installs a plugin that is not installed", () => {
    expect(communityAction(community(), open)).toEqual({ label: "Install", disabled: false, hint: "" });
  });

  it("shows an installed plugin as Installed", () => {
    expect(communityAction(community({ installedVersion: "1.0.0" }), open)).toMatchObject({ label: "Installed", disabled: true });
  });

  it("offers an update with its version", () => {
    expect(communityAction(community({ version: "1.1.0", installedVersion: "1.0.0", update: true }), open))
      .toEqual({ label: "Update to 1.1.0", disabled: false, hint: "" });
  });

  it("refuses a code plugin under Restricted mode", () => {
    expect(communityAction(community({ kind: "code" }), restricted)).toEqual({
      label: "Install", disabled: true, hint: "Turn Restricted mode off to install plugins that run code.",
    });
    expect(communityAction(community({ kind: "data" }), restricted).disabled).toBe(false);
  });

  it("refuses a plugin that needs a newer app, with its reason", () => {
    expect(communityAction(community({ state: "needs-app", reason: "Needs Project Ops 0.14.0." }), open))
      .toMatchObject({ disabled: true, hint: "Needs Project Ops 0.14.0." });
  });

  it("refuses everything in safe mode", () => {
    expect(communityAction(community(), safe)).toMatchObject({
      disabled: true, hint: "Safe mode is on for this run. Restart without it to change plugins.",
    });
  });
});

describe("updatesText", () => {
  it("counts the plugins with an update", () => {
    expect(updatesText([community(), community({ update: true })])).toBe("Updates for 1 plugin");
    expect(updatesText([community({ update: true }), community({ id: "b", update: true })])).toBe("Updates for 2 plugins");
    expect(updatesText([community()])).toBe("Every plugin is up to date");
  });
});

describe("sortPlugins", () => {
  it("orders by name without regard to case, then by id, and leaves the input alone", () => {
    const list = [plugin({ id: "c", name: "beta" }), plugin({ id: "b", name: "Alpha" }), plugin({ id: "a", name: "alpha" })];
    expect(sortPlugins(list).map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(list[0].id).toBe("c");
  });
});

describe("switchedOffText", () => {
  it("counts with the right plural, and says so when nothing was on", () => {
    expect(switchedOffText(1)).toBe("1 plugin switched off. Restart without safe mode to use plugins again.");
    expect(switchedOffText(3)).toBe("3 plugins switched off. Restart without safe mode to use plugins again.");
    expect(switchedOffText(0)).toBe("No plugin was switched on.");
  });
});
