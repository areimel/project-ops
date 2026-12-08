import type { LinkKey } from "../../shared/brand";
import { keysOf } from "../../shared/commands";
import type { MenuSection } from "../../shared/menuModel";
import type { WindowAction } from "../../shared/windowActions";

/** What selecting an item does; the component attaches the real handler. */
export type MenuRun =
  | { kind: "command"; id: string }
  | { kind: "action"; action: WindowAction }
  | { kind: "link"; key: LinkKey }
  | { kind: "about" };

export interface AppMenuItem { id: string; label: string; shortcut?: string; disabled?: boolean; run: MenuRun }
export interface AppMenuGroup { label: string; items: AppMenuItem[] }

export interface AppMenuState {
  maximized: boolean;
  /** Whether a command has a live handler right now. */
  runnable(id: string): boolean;
}

/** Pure: menu sections to the in-page menu's groups. Separators go (the headings divide), empty sections go. */
export function appMenuGroups(sections: readonly MenuSection[], state: AppMenuState): AppMenuGroup[] {
  const groups: AppMenuGroup[] = [];
  for (const s of sections) {
    const items: AppMenuItem[] = [];
    for (const e of s.entries) {
      switch (e.kind) {
        case "command":
          items.push({ id: e.spec.id, label: e.spec.label, shortcut: keysOf(e.spec)[0], disabled: !state.runnable(e.spec.id), run: { kind: "command", id: e.spec.id } });
          break;
        case "action":
          items.push({
            id: `action:${e.action}`, shortcut: e.accelerator, run: { kind: "action", action: e.action },
            label: e.action === "toggle-maximize" && state.maximized ? "Restore" : e.label,
          });
          break;
        case "link": items.push({ id: `link:${e.key}`, label: e.label, run: { kind: "link", key: e.key } }); break;
        case "about": items.push({ id: "about", label: e.label, run: { kind: "about" } }); break;
        case "separator": break;
      }
    }
    if (items.length) groups.push({ label: s.label, items });
  }
  return groups;
}
