import { describe, expect, it } from "vitest";
import { pluginPageId, resolvePage, settingsPages } from "../../renderer/settings/settingsPagesModel";

const ids = (e: { id: string }[]) => e.map((x) => x.id);

describe("settingsPages", () => {
  it("lists the built-in pages in order, General first", () => {
    expect(ids(settingsPages({ newsOn: true, aiOn: true, plugins: [] }))).toEqual(
      ["general", "projects", "appearance", "features", "plugins", "ai", "news", "data", "about"]);
  });
  it("leaves News out while the feature is off", () => {
    expect(ids(settingsPages({ newsOn: false, aiOn: false, plugins: [] }))).not.toContain("news");
  });
  it("shows AI after Plugins only while the feature is on", () => {
    expect(ids(settingsPages({ newsOn: false, aiOn: true, plugins: [] }))).toContain("ai");
    expect(ids(settingsPages({ newsOn: true, aiOn: false, plugins: [] }))).not.toContain("ai");
  });
  it("adds one page per plugin, deduped, in first-seen order, after the built-ins", () => {
    const list = settingsPages({ newsOn: true, aiOn: true, plugins: [
      { pluginId: "b", name: "Bee" }, { pluginId: "a", name: "Ant" }, { pluginId: "b", name: "Bee" },
    ] });
    const plugin = list.filter((e) => e.group === "plugin");
    expect(plugin.map((e) => [e.id, e.label])).toEqual([["plugin.b", "Bee"], ["plugin.a", "Ant"]]);
    expect(list.slice(-2)).toEqual(plugin);
    expect(list.filter((e) => e.group === "app")).toHaveLength(9);
  });
  it("names plugin pages plugin.<id>", () => { expect(pluginPageId("hello")).toBe("plugin.hello"); });
});

describe("resolvePage", () => {
  const entries = settingsPages({ newsOn: false, aiOn: false, plugins: [{ pluginId: "hello", name: "Hello" }] });
  it("keeps a page that exists", () => {
    expect(resolvePage("about", entries)).toBe("about");
    expect(resolvePage("plugin.hello", entries)).toBe("plugin.hello");
  });
  it("falls back to general", () => {
    expect(resolvePage("news", entries)).toBe("general");
    expect(resolvePage("ai", entries)).toBe("general");
    expect(resolvePage("nope", entries)).toBe("general");
    expect(resolvePage("plugin.gone", entries)).toBe("general");
  });
});
