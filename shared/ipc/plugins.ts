import type { ActivationReport, CommunityPluginView, PluginsState, PluginView } from "../plugins/view";
import type { PluginThemeView } from "../plugins/themes";
import { event, invoke } from "./define";

// Plugins (electron/features/plugins/). No channel takes a path, a URL or a command: a plugin is named by its id.
export const pluginsIpc = {
  "plugins:list": invoke<[], PluginView[]>(),
  "plugins:themes": invoke<[], PluginThemeView[]>(),                 // enabled, compatible plugins only; [] in safe mode
  "plugins:state": invoke<[], PluginsState>(),
  "plugins:set-restricted": invoke<[boolean], PluginsState>(),       // off asks in main first; returns the state in force
  "plugins:set-enabled": invoke<[string, boolean], void>(),          // enabling a code plugin asks in main first
  "plugins:install-folder": invoke<[], { id: string; name: string } | null>(),   // null = dialog cancelled
  "plugins:remove": invoke<[string], void>(),
  "plugins:disable-all": invoke<[], number>(),                       // switch every plugin off; the one write safe mode allows
  "plugins:open-folder": invoke<[], void>(),
  "plugins:open-author": invoke<[string], void>(),
  "plugins:data-get": invoke<[string], unknown>(),                   // null when nothing saved
  "plugins:data-set": invoke<[string, unknown], void>(),
  "plugins:activation": invoke<[string, ActivationReport, string], void>(),   // message "" unless failed
  "plugins:community": invoke<[], CommunityPluginView[]>(),          // refused while community-plugins is off
  "plugins:community-install": invoke<[string], void>(),             // install or update
  "plugins:changed": event<null>(),
} as const;
