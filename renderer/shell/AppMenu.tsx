import { MenuButton, type MenuGroup } from "../components/common/MenuButton";
import { menuSections } from "../../shared/menuModel";
import type { AppDefinition } from "../apps/types";
import { useApps } from "./registry/appRegistry";
import { IS_MAC } from "../utils/platform";
import { appMenuGroups, type AppMenuItem } from "./appMenuModel";
import { menuContext } from "./commandTable";
import type { HandlerRegistry } from "./handlerRegistry";
import { fire } from "./ipcSafe";

interface Props {
  registry: HandlerRegistry;
  activeApp: AppDefinition | null;
  maximized: boolean;
  onAbout(): void;
}

function selectOf(item: AppMenuItem, registry: HandlerRegistry, onAbout: () => void): () => void {
  const r = item.run;
  switch (r.kind) {
    case "command": return () => { registry.run(r.id); };
    case "action": return () => fire(() => window.app.invoke("window:action", r.action), "Running a window action");
    case "link": return () => fire(() => window.app.invoke("links:open", r.key), "Opening a link");
    case "about": return onAbout;
  }
}

/** The title bar's menu: what the native menu bar held, from the same menu model. */
export function AppMenu({ registry, activeApp, maximized, onAbout }: Props) {
  const apps = useApps();
  const sections = menuSections({ mac: IS_MAC, dev: import.meta.env.DEV, context: menuContext(activeApp, apps) });
  const groups: MenuGroup[] = appMenuGroups(sections, { maximized, runnable: (id) => registry.has(id) }).map((g) => ({
    label: g.label,
    items: g.items.map((i) => ({ id: i.id, label: i.label, shortcut: i.shortcut, disabled: i.disabled, onSelect: selectOf(i, registry, onAbout) })),
  }));
  return <MenuButton icon="menu" label="Menu" groups={groups} />;
}
