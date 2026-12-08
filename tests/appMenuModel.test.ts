import { describe, expect, it } from "vitest";
import type { MenuContext } from "../shared/commands";
import { menuSections } from "../shared/menuModel";
import { appMenuGroups } from "../renderer/shell/appMenuModel";

const ctx: MenuContext = {
  apps: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
  app: { name: "A", commands: [{ id: "a.new", label: "New", group: "A", keys: ["n"] }] },
};
const groups = (o: { dev?: boolean; maximized?: boolean; live?: (id: string) => boolean } = {}) =>
  appMenuGroups(menuSections({ mac: false, dev: !!o.dev, context: ctx }), { maximized: !!o.maximized, runnable: o.live ?? (() => true) });
const item = (id: string, o = {}) => groups(o).flatMap((g) => g.items).find((i) => i.id === id)!;

describe("appMenuGroups", () => {
  it("keeps the sections as headings, in order", () => {
    expect(groups().map((g) => g.label)).toEqual(["File", "Edit", "View", "Go", "A", "Window", "Help"]);
  });
  it("has no separators and no empty groups", () => {
    for (const g of groups()) expect(g.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(groups())).not.toContain("separator");
  });
  it("maps commands with their first key and disables inactive ones", () => {
    expect(item("a.new")).toMatchObject({ label: "New", shortcut: "n", disabled: false, run: { kind: "command", id: "a.new" } });
    expect(item("a.new", { live: (id: string) => id !== "a.new" }).disabled).toBe(true);
  });
  it("maps actions, links and about", () => {
    expect(item("action:copy")).toMatchObject({ shortcut: "CmdOrCtrl+C", run: { kind: "action", action: "copy" } });
    expect(item("link:website").run).toEqual({ kind: "link", key: "website" });
    expect(item("about").run).toEqual({ kind: "about" });
  });
  it("reads Restore while maximized", () => {
    expect(item("action:toggle-maximize").label).toBe("Maximize");
    expect(item("action:toggle-maximize", { maximized: true }).label).toBe("Restore");
  });
  it("has the Developer section only in dev", () => {
    expect(groups().some((g) => g.label === "Developer")).toBe(false);
    expect(groups({ dev: true }).at(-1)?.label).toBe("Developer");
  });
});
