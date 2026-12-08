// The menu's sections as data, shared by the native menu (electron/menuTemplate.ts) and the in-page menu.
// Pure: imports the command table and the brand only.
import { brand, type LinkKey } from "./brand";
import { SHELL_COMMANDS, goCommands, type CommandSpec, type MenuContext } from "./commands";
import { ACTION_ACCELERATOR, ACTION_LABEL, type WindowAction } from "./windowActions";

export type MenuEntry =
  | { kind: "command"; spec: CommandSpec }
  | { kind: "action"; action: WindowAction; label: string; accelerator?: string }
  | { kind: "link"; key: LinkKey; label: string }
  | { kind: "about"; label: string }
  | { kind: "separator" };

export interface MenuSection { label: string; entries: MenuEntry[] }

export interface MenuEnv { mac: boolean; dev: boolean; context: MenuContext }

export const LINK_ITEMS: ReadonlyArray<readonly [LinkKey, string]> = [
  ["website", "Website"], ["issues", "Report an issue"], ["source", "Source code"],
];

const SEP: MenuEntry = { kind: "separator" };
const commands = (list: readonly CommandSpec[]): MenuEntry[] =>
  list.filter((c) => c.menu !== false).map((spec) => ({ kind: "command", spec }));
const action = (a: WindowAction): MenuEntry => {
  const accelerator = ACTION_ACCELERATOR[a];
  return { kind: "action", action: a, label: ACTION_LABEL[a], ...(accelerator ? { accelerator } : {}) };
};
/** Joins groups with one separator between non-empty groups. */
const groups = (...lists: MenuEntry[][]): MenuEntry[] =>
  lists.filter((l) => l.length > 0).flatMap((l, i) => (i ? [SEP, ...l] : l));

export function menuSections(env: MenuEnv): MenuSection[] {
  const group = (g: string): MenuEntry[] => commands(SHELL_COMMANDS.filter((c) => c.group === g));
  const app = env.context.app;
  const sections: MenuSection[] = [
    { label: "File", entries: groups(group("File"), [action(env.mac ? "close" : "quit")]) },
    { label: "Edit", entries: groups([action("undo"), action("redo")], (["cut", "copy", "paste", "select-all"] as const).map(action)) },
    { label: "View", entries: group("View") },
    { label: "Go", entries: groups(group("Go"), commands(goCommands(env.context.apps))) },
    ...(app ? [{ label: app.name, entries: commands(app.commands) }] : []),
    { label: "Window", entries: (["minimize", "toggle-maximize", "close"] as const).map(action) },
    {
      label: "Help",
      entries: groups(
        group("Help"),
        LINK_ITEMS.map(([key, label]): MenuEntry => ({ kind: "link", key, label })),
        env.mac ? [] : [{ kind: "about", label: `About ${brand.name}` }],
      ),
    },
  ];
  if (env.dev) sections.push({ label: "Developer", entries: (["reload", "force-reload", "toggle-devtools"] as const).map(action) });
  return sections;
}
