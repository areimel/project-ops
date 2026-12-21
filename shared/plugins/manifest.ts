// A plugin's manifest.json: heal it (never throws) and say whether this app can run it.
import { isObject, line } from "../collections/heal";
import { healLink } from "../projects/record";
import { compareVersions, isVersion } from "../update";
import { PLUGIN_API_VERSION, PLUGIN_FILES, PLUGIN_LIMITS, MANIFEST_VERSION, isPluginId, type PluginKind } from "./limits";
import { healThemeDef, type PluginThemeDef } from "./themes";

export * from "./limits";

export type PluginState = "ok" | "damaged" | "needs-app" | "needs-api";

export interface PluginManifest {
  manifestVersion: number;
  id: string;
  name: string;
  version: string;
  minAppVersion: string;
  description: string;
  author: string;
  authorUrl: string | null;
  apiVersion: number | null;
  /** Has the "main.js" entry: a code plugin. */
  renderer: boolean;
  /** The reserved Node-side `main` field is present. */
  hasMainPart: boolean;
  themes: PluginThemeDef[];
}

export const pluginKind = (m: PluginManifest): PluginKind => (m.renderer ? "code" : "data");

type Healed = { ok: true; manifest: PluginManifest } | { ok: false; reason: string };
const bad = (reason: string): Healed => ({ ok: false, reason });

export function healManifest(raw: unknown): Healed {
  try {
    if (!isObject(raw)) return bad("The manifest must be a JSON object.");
    const mv = raw.manifestVersion;
    if (typeof mv !== "number" || !Number.isInteger(mv) || mv < 1) return bad("The manifest's manifestVersion must be a whole number, 1 or more.");
    if (!isPluginId(raw.id)) return bad("The manifest's id must be 2 to 32 lower-case letters, digits or hyphens, starting with a letter, and not a name Project Ops uses.");
    const name = line(raw.name, PLUGIN_LIMITS.name);
    if (name === "") return bad("The manifest needs a name.");
    if (!isVersion(raw.version)) return bad("The manifest's version must look like 1.2.3.");
    if (!isVersion(raw.minAppVersion)) return bad("The manifest's minAppVersion must look like 1.2.3.");

    let renderer = false;
    if (raw.renderer !== undefined) {
      if (raw.renderer !== PLUGIN_FILES.renderer) return bad(`The manifest's renderer must be "${PLUGIN_FILES.renderer}".`);
      renderer = true;
    }
    const av = raw.apiVersion;
    const apiOk = typeof av === "number" && Number.isInteger(av) && av >= 1;
    if (renderer && !apiOk) return bad("A plugin with code needs an apiVersion that is a whole number, 1 or more.");

    const contributes = isObject(raw.contributes) ? raw.contributes : {};
    const themes: PluginThemeDef[] = [];
    if (Array.isArray(contributes.themes)) {
      for (const t of contributes.themes) {
        if (themes.length >= PLUGIN_LIMITS.themes) break;
        const def = healThemeDef(t);
        if (def && !themes.some((x) => x.id === def.id)) themes.push(def);
      }
    }

    return {
      ok: true,
      manifest: {
        manifestVersion: mv,
        id: raw.id,
        name,
        version: raw.version,
        minAppVersion: raw.minAppVersion,
        description: line(raw.description, PLUGIN_LIMITS.description),
        author: line(raw.author, PLUGIN_LIMITS.author),
        authorUrl: healLink(raw.authorUrl),
        apiVersion: renderer && apiOk ? av : null,
        renderer,
        hasMainPart: raw.main !== undefined,
        themes,
      },
    };
  } catch {
    return bad("The manifest could not be read.");
  }
}

export function compatibility(m: PluginManifest, appVersion: string): { state: PluginState; reason: string } {
  if (m.manifestVersion > MANIFEST_VERSION) return { state: "needs-app", reason: "Made for a newer version of Project Ops." };
  if (compareVersions(m.minAppVersion, appVersion) > 0) return { state: "needs-app", reason: `Needs Project Ops ${m.minAppVersion} or later.` };
  if (m.apiVersion !== null && m.apiVersion > PLUGIN_API_VERSION) {
    return { state: "needs-api", reason: `Needs a newer version of Project Ops (plugin API ${m.apiVersion}).` };
  }
  return { state: "ok", reason: "" };
}
