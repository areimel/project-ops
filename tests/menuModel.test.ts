import { describe, expect, it } from "vitest";
import type { CommandSpec, MenuContext } from "../shared/commands";
import { menuSections, type MenuEntry } from "../shared/menuModel";

const apps = [{ id: "notes", name: "Notes" }, { id: "tasks", name: "Tasks" }];
const cmd = (over: Partial<CommandSpec> = {}): CommandSpec => ({ id: "notes.new", label: "New note", group: "Notes", ...over });
const ctx: MenuContext = { apps, app: { name: "Notes", commands: [cmd(), cmd({ id: "notes.hid", label: "Hidden", menu: false })] } };
const sections = (o: { mac?: boolean; dev?: boolean; context?: MenuContext } = {}) =>
  menuSections({ mac: !!o.mac, dev: !!o.dev, context: o.context ?? ctx });
const find = (label: string, o = {}) => sections(o).find((s) => s.label === label)!;
const kinds = (es: MenuEntry[]) => es.map((e) => (e.kind === "action" ? e.action : e.kind));

describe("menuSections", () => {
  it("orders the sections and adds the app's from the context", () => {
    expect(sections().map((s) => s.label)).toEqual(["File", "Edit", "View", "Go", "Notes", "Window", "Help"]);
    expect(sections({ context: { apps, app: null } }).map((s) => s.label)).not.toContain("Notes");
  });
  it("has Developer last, only in dev", () => {
    expect(sections().some((s) => s.label === "Developer")).toBe(false);
    const dev = sections({ dev: true });
    expect(dev[dev.length - 1].label).toBe("Developer");
    expect(kinds(dev[dev.length - 1].entries)).toEqual(["reload", "force-reload", "toggle-devtools"]);
  });
  it("File ends in close on mac, quit elsewhere", () => {
    expect(kinds(find("File").entries).at(-1)).toBe("quit");
    expect(kinds(find("File", { mac: true }).entries).at(-1)).toBe("close");
  });
  it("Edit and Window hold their actions", () => {
    expect(kinds(find("Edit").entries)).toEqual(["undo", "redo", "separator", "cut", "copy", "paste", "select-all"]);
    expect(kinds(find("Window").entries)).toEqual(["minimize", "toggle-maximize", "close"]);
  });
  it("Help has links, and About off macOS only", () => {
    expect(kinds(find("Help").entries).filter((k) => k === "link")).toHaveLength(3);
    expect(kinds(find("Help").entries).at(-1)).toBe("about");
    expect(kinds(find("Help", { mac: true }).entries)).not.toContain("about");
  });
  it("leaves out menu: false commands", () => {
    const labels = find("Notes").entries.map((e) => (e.kind === "command" ? e.spec.label : ""));
    expect(labels).toEqual(["New note"]);
  });
  it("never starts, ends or doubles a separator", () => {
    for (const mac of [true, false]) for (const context of [ctx, { apps: [apps[0]], app: null }, { apps: [], app: { name: "X", commands: [] } }]) {
      for (const s of sections({ mac, dev: true, context })) {
        const k = kinds(s.entries);
        expect(k[0]).not.toBe("separator");
        expect(k.at(-1)).not.toBe("separator");
        k.forEach((x, i) => { if (x === "separator") expect(k[i + 1]).not.toBe("separator"); });
      }
    }
  });
  it("a single app gives only Go home in Go", () => {
    const go = menuSections({ mac: false, dev: false, context: { apps: [apps[0]], app: null } }).find((s) => s.label === "Go")!;
    expect(go.entries.map((e) => (e.kind === "command" ? e.spec.label : e.kind))).toEqual(["Go home"]);
  });
});
