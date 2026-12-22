import type { DeepLink } from "../../shared/ipc/app";

/** The Settings subpage that opens when none is named. */
export const DEFAULT_SETTINGS_PAGE = "general";

/** `page` is the open Settings subpage: a built-in page id, or `plugin.<pluginId>` for a plugin's page. */
export type Route = { view: "settings"; page: string } | { view: "app"; appId: string; recordId: string | null };
export type RouterAction = { type: "home" } | { type: "settings"; page?: string } | { type: "open"; appId: string; recordId?: string }
  | { type: "deep-link"; link: DeepLink };

/** The home screen is the first app. */
export function homeRoute(appIds: readonly string[]): Route {
  return { view: "app", appId: appIds[0] ?? "", recordId: null };
}

function open(appId: string | undefined, recordId: string | undefined, appIds: readonly string[]): Route {
  if (!appId || !appIds.includes(appId)) return homeRoute(appIds);
  return { view: "app", appId, recordId: recordId ?? null };
}

/** Pure. "home" and an unknown app (from a stale link) go to the first app. */
export function routerReducer(_route: Route, action: RouterAction, appIds: readonly string[]): Route {
  switch (action.type) {
    case "home": return homeRoute(appIds);
    case "settings": return { view: "settings", page: action.page ?? DEFAULT_SETTINGS_PAGE };
    case "open": return open(action.appId, action.recordId, appIds);
    case "deep-link": {
      const { view, appId, recordId, page } = action.link;
      if (view === "settings") return { view: "settings", page: page ?? DEFAULT_SETTINGS_PAGE };
      return view === "app" ? open(appId, recordId, appIds) : homeRoute(appIds);
    }
  }
}

/**
 * True when moving between the two routes leaves the screen that is showing (so a navigation guard applies).
 * Moving between Settings subpages stays on the Settings screen.
 */
export function leavesScreen(from: Route, to: Route): boolean {
  if (from.view === "app" && to.view === "app") return from.appId !== to.appId;
  return from.view !== to.view; // settings to settings (any page) is the same screen
}

/** An app route whose app has left the registry (a feature switched off, a plugin gone) goes home. */
export function routeFor(route: Route, appIds: readonly string[]): Route {
  return route.view === "app" && !appIds.includes(route.appId) ? homeRoute(appIds) : route;
}

/**
 * True while a deep link must wait: settings have not loaded (the feature switches are unknown), or it names an app
 * that is not there yet and plugin activation has not finished (a plugin screen may still register), or it names a
 * plugin's settings page (`plugin.<id>`) and plugin activation has not finished (the page may still register).
 */
export function holdsLink(
  link: DeepLink, appIds: readonly string[], ready: { settings: boolean; plugins: boolean },
): boolean {
  if (!ready.settings) return true;
  if (link.view === "settings") return !!link.page?.startsWith("plugin.") && !ready.plugins;
  return link.view === "app" && !!link.appId && !appIds.includes(link.appId) && !ready.plugins;
}
