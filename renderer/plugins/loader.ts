// The two things that touch the browser: import() of a plugin's module and its optional stylesheet.
import { pluginFileUrl } from "../../shared/csp";
import type { PluginModule } from "./runner";

/** Adds `<link data-plugin>` (a missing file is no error) and imports the module; the stamp makes an update load fresh code. */
export async function loadPlugin(id: string, stamp: number): Promise<PluginModule> {
  addStyles(id, stamp);
  const ns: unknown = await import(/* @vite-ignore */ pluginFileUrl(id, "main.js", stamp));
  const activate = (ns as { activate?: unknown } | null)?.activate;
  if (typeof activate !== "function") throw new Error("main.js does not export an activate function.");
  return ns as PluginModule;
}

function addStyles(id: string, stamp: number): void {
  removeStyles(id);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.dataset.plugin = id;
  link.href = pluginFileUrl(id, "styles.css", stamp);
  document.head.appendChild(link);
}

export function removeStyles(id: string): void {
  for (const el of document.querySelectorAll("link[data-plugin]")) {
    if ((el as HTMLElement).dataset.plugin === id) el.remove();
  }
}
