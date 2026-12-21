import { brand } from "../../shared/brand";
import { isRecordId } from "../../shared/collections/base";
import type { DeepLink } from "../../shared/ipc/app";

// project-ops://home | project-ops://settings[/<page>] | project-ops://settings/plugin/<pluginId> | project-ops://open/<appId>[/<recordId>]
const APP_ID = /^[a-z][a-z0-9-]{0,31}$/;
const MAX_URL = 200;
const URL_SHAPE = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([A-Za-z]+)((?:\/[^/?#\s]+){0,3})\/?$/;

function settingsLink(segments: string[]): DeepLink | null {
  if (segments.length === 0) return { view: "settings" };
  if (!APP_ID.test(segments[0])) return null;
  if (segments.length === 1) return { view: "settings", page: segments[0] };
  if (segments.length === 2 && segments[0] === "plugin" && APP_ID.test(segments[1])) {
    return { view: "settings", page: `plugin.${segments[1]}` };
  }
  return null;
}

/** Strict: anything that is not exactly one of these forms (query, fragment, extra segments, odd ids) is null. */
export function parseDeepLink(url: string): DeepLink | null {
  if (typeof url !== "string" || url.length > MAX_URL) return null;
  const m = URL_SHAPE.exec(url);
  if (!m || m[1].toLowerCase() !== brand.scheme) return null;
  const host = m[2].toLowerCase();
  const segments = m[3].split("/").slice(1);
  if (host === "home") return segments.length === 0 ? { view: "home" } : null;
  if (host === "settings") return settingsLink(segments);
  if (host !== "open" || segments.length < 1 || segments.length > 2) return null;
  const [appId, recordId] = segments;
  if (!APP_ID.test(appId)) return null;
  if (recordId === undefined) return { view: "app", appId };
  return isRecordId(recordId) ? { view: "app", appId, recordId } : null;
}

/** What a launch or second-instance command line asks for: the first deep link. Every other argument is ignored. */
export function argvTargets(argv: readonly string[]): { link: DeepLink | null } {
  for (const arg of argv.slice(1)) {
    if (typeof arg !== "string") continue;
    if (arg === "--") break;
    if (arg.startsWith("-")) continue;
    const link = parseDeepLink(arg);
    if (link) return { link };
  }
  return { link: null };
}
