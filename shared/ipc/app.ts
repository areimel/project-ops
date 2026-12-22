import type { LinkKey } from "../brand";
import type { MenuContext } from "../commands";
import type { WindowAction, WindowState } from "../windowActions";
import { event, invoke } from "./define";

export interface AppInfo { version: string; platform: string; electron: string; chrome: string; node: string; isPackaged: boolean }
export interface DeepLink { view: "home" | "settings" | "app"; appId?: string; recordId?: string; page?: string }
// project-ops://home | project-ops://settings[/<page>] | project-ops://settings/plugin/<pluginId>
//   | project-ops://open/<appId>[/<recordId>]  (a plugin's settings page is `page: "plugin.<pluginId>"`)
// appId matches ^[a-z][a-z0-9-]{0,31}$, recordId isRecordId; the renderer checks appId against its registry.

export const appIpc = {
  "app:info": invoke<[], AppInfo>(),
  "app:ready": invoke<[], void>(),                       // main then flushes queued app:deep-link
  "app:deep-link": event<DeepLink>(),
  "menu:set-context": invoke<[MenuContext], void>(),
  "menu:command": event<string>(),                       // command id; renderer checks it is active
  "window:set-guard": invoke<[message: string | null], void>(),
  "window:close-requested": event(),
  "window:confirm-close": invoke<[], void>(),
  "window:toggle-fullscreen": invoke<[], void>(),
  "window:action": invoke<[WindowAction], void>(),
  "window:state": invoke<[], WindowState>(),
  "window:state-changed": event<WindowState>(),
  "log:write": invoke<[level: "info" | "warn" | "error", message: string], void>(),  // max 2 000 chars, 20/min
  "links:open": invoke<[LinkKey], void>(),
} as const;
