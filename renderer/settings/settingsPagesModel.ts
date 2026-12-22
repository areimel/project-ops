import type { IconName } from "../components/common/Icon";
import { DEFAULT_SETTINGS_PAGE } from "../shell/router";

export type SettingsGroup = "app" | "plugin";
export interface SettingsPageEntry { id: string; label: string; icon: IconName; group: SettingsGroup }

/** The built-in pages in nav order. `ai` and `news` show only while their feature is on. */
export const SETTINGS_PAGES: readonly { id: string; label: string; icon: IconName }[] = [
  { id: "general", label: "General", icon: "sliders" },
  { id: "projects", label: "Projects", icon: "folder" },
  { id: "appearance", label: "Appearance", icon: "colors-swatch" },
  { id: "features", label: "Features", icon: "check" },
  { id: "plugins", label: "Plugins", icon: "package" },
  { id: "ai", label: "AI", icon: "cpu" },
  { id: "news", label: "News", icon: "rss" },
  { id: "data", label: "Data", icon: "save" },
  { id: "about", label: "About", icon: "circle-info" },
];

export const PLUGIN_PAGE_PREFIX = "plugin.";
export const pluginPageId = (pluginId: string): string => `${PLUGIN_PAGE_PREFIX}${pluginId}`;

/** Built-in pages, then one page per plugin that registered settings sections (first-seen order, deduped by id). */
export function settingsPages(opts: { newsOn: boolean; aiOn: boolean; plugins: readonly { pluginId: string; name: string }[] }): SettingsPageEntry[] {
  const app = SETTINGS_PAGES.filter((p) => (p.id !== "news" || opts.newsOn) && (p.id !== "ai" || opts.aiOn)).map((p): SettingsPageEntry => ({ ...p, group: "app" }));
  const seen = new Set<string>();
  const plugin: SettingsPageEntry[] = [];
  for (const p of opts.plugins) {
    if (seen.has(p.pluginId)) continue;
    seen.add(p.pluginId);
    plugin.push({ id: pluginPageId(p.pluginId), label: p.name, icon: "package", group: "plugin" });
  }
  return [...app, ...plugin];
}

/** The page to show: the asked one when it exists, else General. */
export function resolvePage(page: string, entries: readonly SettingsPageEntry[]): string {
  return entries.some((e) => e.id === page) ? page : DEFAULT_SETTINGS_PAGE;
}
