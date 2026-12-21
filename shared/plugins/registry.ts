// The community list: plugins/registry.json on the main branch of the source repository.
// Addresses are built here from constants and a validated id and file name; nothing in the JSON is ever an address.
import { brand } from "../brand";
import { isObject, line } from "../collections/heal";
import { isVersion } from "../update";
import { PLUGIN_FILES, PLUGIN_LIMITS, fileCap, isPluginId, type PluginKind } from "./limits";

export const PLUGIN_HOSTS = ["raw.githubusercontent.com"] as const;

const REPO_PATH = new URL(brand.links.source).pathname.replace(/\/+$/, ""); // "/areimel/project-ops"
const BASE_PATH = `${REPO_PATH}/main/plugins/`;
export const REGISTRY_URL = `https://${PLUGIN_HOSTS[0]}${BASE_PATH}registry.json`;

const MAX_ENTRIES = 200;
const SHA256 = /^[0-9a-f]{64}$/;
const FILE_NAMES: readonly string[] = Object.values(PLUGIN_FILES);

export interface RegistryEntry {
  id: string;
  name: string;
  author: string;
  description: string;
  version: string;
  minAppVersion: string;
  kind: PluginKind;
  files: { name: string; size: number; sha256: string }[];
}

function parseFiles(raw: unknown, kind: PluginKind): RegistryEntry["files"] | null {
  if (!Array.isArray(raw) || raw.length > FILE_NAMES.length) return null;
  const files: RegistryEntry["files"] = [];
  for (const f of raw) {
    if (!isObject(f)) return null;
    const { name, size, sha256 } = f;
    if (typeof name !== "string" || !FILE_NAMES.includes(name) || files.some((x) => x.name === name)) return null;
    const cap = fileCap(name);
    if (cap === null || typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > cap) return null;
    if (typeof sha256 !== "string" || !SHA256.test(sha256.toLowerCase())) return null;
    files.push({ name, size, sha256: sha256.toLowerCase() });
  }
  if (!files.some((x) => x.name === PLUGIN_FILES.manifest)) return null;
  if (files.some((x) => x.name === PLUGIN_FILES.renderer) !== (kind === "code")) return null;
  return files;
}

function parseEntry(raw: unknown): RegistryEntry | null {
  if (!isObject(raw)) return null;
  if (!isPluginId(raw.id)) return null;
  const name = line(raw.name, PLUGIN_LIMITS.name);
  if (name === "") return null;
  if (!isVersion(raw.version) || !isVersion(raw.minAppVersion)) return null;
  if (raw.kind !== "data" && raw.kind !== "code") return null;
  const files = parseFiles(raw.files, raw.kind);
  if (!files) return null;
  return {
    id: raw.id, name,
    author: line(raw.author, PLUGIN_LIMITS.author),
    description: line(raw.description, PLUGIN_LIMITS.description),
    version: raw.version, minAppVersion: raw.minAppVersion, kind: raw.kind, files,
  };
}

/** The valid entries of a `{ version: 1, plugins: [...] }` list; anything else gives []. Never throws. */
export function parseRegistry(raw: unknown): RegistryEntry[] {
  try {
    if (!isObject(raw) || raw.version !== 1 || !Array.isArray(raw.plugins)) return [];
    const out: RegistryEntry[] = [];
    for (const item of raw.plugins) {
      if (out.length >= MAX_ENTRIES) break;
      const e = parseEntry(item);
      if (e && !out.some((x) => x.id === e.id)) out.push(e);
    }
    return out;
  } catch {
    return [];
  }
}

/** The address of one file of one listed plugin. Throws on an id or name that is not valid. */
export function registryFileUrl(id: string, name: string): string {
  if (!isPluginId(id)) throw new Error("That is not a valid plugin id.");
  if (!FILE_NAMES.includes(name)) throw new Error("That is not a file a plugin may have.");
  return `https://${PLUGIN_HOSTS[0]}${BASE_PATH}${id}/${name}`;
}

/** True only for https on an allowed host, default port, no credentials, under the repository's plugins folder. */
export function isPluginUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (PLUGIN_HOSTS as readonly string[]).includes(u.hostname)
      && u.port === "" && u.username === "" && u.password === "" && u.pathname.startsWith(BASE_PATH);
  } catch {
    return false;
  }
}
