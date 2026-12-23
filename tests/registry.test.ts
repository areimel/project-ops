import { describe, expect, it } from "vitest";
import { COMMAND_ID, goCommands } from "../shared/commands";
import { isFeatureOn, type FeatureId, type FeatureOverrides } from "../shared/features";
import { RESERVED_PLUGIN_IDS } from "../shared/plugins/manifest";
import { BASE_APPS, DEV_APPS } from "../renderer/apps/registry";
import { activeCommands } from "../renderer/shell/commandTable";
import { visibleApps } from "../renderer/shell/registry/registryModel";

const all = () => visibleApps(BASE_APPS, DEV_APPS, () => true, []);
const withFlags = (o: FeatureOverrides) => visibleApps(BASE_APPS, DEV_APPS, (id: FeatureId) => isFeatureOn(id, o), []);

describe("app registry", () => {
  it("has the dashboard first (the home screen), then projects, tasks, resources and chat", () => {
    expect(BASE_APPS.map((a) => a.id)).toEqual(["dashboard", "projects", "tasks", "resources", "chat"]);
  });
  it("lists the dev-only apps separately", () => {
    expect(DEV_APPS.map((a) => a.id)).toEqual(["styleguide"]);
  });
  it("marks tasks, resources and chat with their feature, and no other built-in", () => {
    const by = Object.fromEntries(BASE_APPS.map((a) => [a.id, a.feature]));
    expect(by).toEqual({ dashboard: undefined, projects: undefined, tasks: "tasks", resources: "resources", chat: "ai-chat" });
  });
  it("keeps the base apps first, then the dev apps", () => {
    expect(all().map((a) => a.id)).toEqual([...BASE_APPS, ...DEV_APPS].map((a) => a.id));
  });
  it("drops an app whose feature is off, and Go numbers follow", () => {
    const apps = visibleApps(BASE_APPS, DEV_APPS, (id) => id !== "tasks", []);
    expect(apps.map((a) => a.id)).toEqual(["dashboard", "projects", "resources", "chat", "styleguide"]);
    expect(goCommands(apps).find((c) => c.id === "go.resources")?.accelerator).toBe("CmdOrCtrl+3");
  });
  it("shows Chat only with AI and AI chat on, as the fifth screen", () => {
    expect(withFlags({}).map((a) => a.id)).not.toContain("chat");
    expect(withFlags({ "ai-chat": true }).map((a) => a.id)).not.toContain("chat");
    const apps = withFlags({ ai: true, "ai-chat": true });
    expect(goCommands(apps).find((c) => c.id === "go.chat")?.accelerator).toBe("CmdOrCtrl+5");
  });
  it("hides the commands of a feature that is off", () => {
    const res = (o: FeatureOverrides) => withFlags(o).find((a) => a.id === "resources");
    expect(res({ news: false })?.commands?.map((c) => c.id)).toEqual(["resources.refresh", "resources.add-service", "resources.add-link"]);
    expect(res({ usage: false })?.commands?.map((c) => c.id)).toEqual(["resources.add-link", "resources.refresh-news", "resources.add-news-source"]);
    expect(res({ resources: false })).toBeUndefined();
  });
  it("keeps built-in ids reserved for plugins", () => {
    for (const a of [...BASE_APPS, ...DEV_APPS]) expect(RESERVED_PLUGIN_IDS).toContain(a.id);
  });
  it("has unique ids, a valid shape, a name and a summary", () => {
    const apps = all();
    expect(new Set(apps.map((a) => a.id)).size).toBe(apps.length);
    for (const a of apps) {
      expect(a.id).toMatch(/^[a-z][a-z0-9-]{0,31}$/);
      expect(a.name.length).toBeGreaterThan(0);
      expect(a.summary.length).toBeGreaterThan(0);
      expect(a.icon).toBeTruthy();
      expect(a.component).toBeTruthy();
    }
  });
  it("gives every command the app's prefix and a valid id", () => {
    for (const a of all()) {
      for (const c of a.commands ?? []) {
        expect(c.id.startsWith(`${a.id}.`), `${c.id} must start with ${a.id}.`).toBe(true);
        expect(c.id).toMatch(COMMAND_ID);
        expect(c.label.length).toBeLessThanOrEqual(60);
      }
    }
  });
  it("keeps every active command set free of duplicate ids and duplicate keys", () => {
    const apps = all();
    for (const a of apps) {
      const set = activeCommands(a, apps);
      const ids = set.map((c) => c.id);
      expect(new Set(ids).size, `${a.id}: ids`).toBe(ids.length);
      const keys = set.flatMap((c) => c.keys ?? []);
      expect(new Set(keys).size, `${a.id}: keys`).toBe(keys.length);
      const accels = set.flatMap((c) => (c.accelerator ? [c.accelerator] : []));
      expect(new Set(accels).size, `${a.id}: accelerators`).toBe(accels.length);
    }
  });
  it("stays within what the native menu accepts", () => {
    expect(all().length).toBeLessThanOrEqual(20);
    for (const a of all()) expect((a.commands ?? []).length).toBeLessThanOrEqual(30);
  });
});
