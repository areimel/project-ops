import { MenuButton, type MenuGroup } from "../../../../components/common/MenuButton";
import type { CatalogueEntry } from "../../types";

const noop = () => {};
const GROUPS: MenuGroup[] = [
  { label: "File", items: [
    { id: "open", label: "Add folder", shortcut: "CmdOrCtrl+O", onSelect: noop },
    { id: "quit", label: "Quit", shortcut: "CmdOrCtrl+Q", onSelect: noop },
  ] },
  { label: "Edit", items: [
    { id: "copy", label: "Copy", shortcut: "CmdOrCtrl+C", onSelect: noop },
    { id: "paste", label: "Paste", shortcut: "CmdOrCtrl+V", onSelect: noop },
  ] },
  { label: "View", items: [
    { id: "clear", label: "Clear filters", disabled: true, onSelect: noop },
    { id: "full", label: "Toggle full screen", shortcut: "F11", onSelect: noop },
  ] },
];

export const entry = {
  id: "menu-button",
  title: "MenuButton",
  family: "overlays",
  source: "renderer/components/common/MenuButton.tsx",
  exports: ["MenuButton", "MenuItemSpec", "MenuGroup"],
  purpose: "An icon button that opens a menu of commands in titled groups, each with its shortcut on the right. Use it for the app menu in the title bar.",
  useFor: [
    "The title bar's app menu: File, Edit, View and the rest, run by keyboard or pointer.",
    "A short list of commands that run at once and close the menu.",
  ],
  notFor: [
    "Choosing one value from a list: use Dropdown.",
    "A few switches or fields that stay open: use Popover.",
  ],
  snippet: "<MenuButton icon=\"menu\" label=\"Menu\" groups={[{ label: \"File\", items: [{ id: \"open\", label: \"Add folder\", shortcut: \"CmdOrCtrl+O\", onSelect }] }]} />",
  specimens: [
    { label: "Closed", render: () => <MenuButton icon="menu" label="Menu" groups={GROUPS} /> },
    {
      label: "Open, aligned to the end", minHeight: 420,
      render: () => (
        <div style={{ display: "flex", justifyContent: "flex-end", minWidth: 304 }}>
          <MenuButton icon="menu" label="Menu" groups={GROUPS} defaultOpen />
        </div>
      ),
    },
  ],
  notes: [
    "Arrow keys, Home and End move between items and skip disabled ones; Enter or Space runs one. Escape closes and returns focus to the button; Tab closes; a click outside closes.",
    "It remembers what had focus before it opened and gives focus back there before running an item, so Edit > Paste lands in the field you were typing in.",
    "defaultOpen exists for this page only.",
  ],
} satisfies CatalogueEntry;
