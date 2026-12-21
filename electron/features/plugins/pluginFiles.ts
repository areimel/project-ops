// Plugin folder I/O (fs only, no electron): scan the plugins root, read a folder's known files, install by
// staging then swap, remove. Only the names in PLUGIN_FILES are ever read or written; symlinks are never followed.
import { lstat, mkdir, readdir, rename, rm, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PLUGIN_FILES, PLUGIN_LIMITS, fileCap, isPluginId, type PluginManifest } from "../../../shared/plugins/manifest";
import { readSmallBytes } from "../smallFile";

const TEMP = /^\.(staging|old)-/;

/**
 * Every plugin folder under `root` (at most 50, by name) with its manifest text (null when that file is unreadable).
 * `present` is every valid plugin id name in the root in any form (folder, symlink, file, past the cap): a row and its data
 * go only when its id is not there. An empty result when `root` does not exist (nothing is installed); `null` when it
 * exists but cannot be read, so the caller must keep what it knows instead of treating every plugin as gone. Never throws.
 */
export interface PluginScan { entries: { folder: string; manifestText: string | null }[]; present: string[] }

export async function scanPluginsFolder(root: string): Promise<PluginScan | null> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT" ? { entries: [], present: [] } : null;
  }
  const names: string[] = [];
  const present: string[] = [];
  for (const e of entries) {
    if (!TEMP.test(e.name) && isPluginId(e.name)) present.push(e.name);
    if (!e.isDirectory()) continue; // false for symlinks, so a linked folder is skipped
    if (TEMP.test(e.name)) {
      await rm(join(root, e.name), { recursive: true, force: true }).catch(() => undefined);
      continue;
    }
    if (e.name.startsWith(".") || !isPluginId(e.name)) continue;
    names.push(e.name);
  }
  names.sort();
  const out: PluginScan["entries"] = [];
  for (const folder of names.slice(0, PLUGIN_LIMITS.plugins)) {
    const bytes = await readSmallBytes(join(root, folder, PLUGIN_FILES.manifest), PLUGIN_LIMITS.manifestBytes);
    out.push({ folder, manifestText: bytes ? bytes.toString("utf8") : null });
  }
  return { entries: out, present };
}

/** The files to install from `dir`: manifest.json, and for a code plugin main.js and (when present) styles.css. Throws owner text. */
export async function readPluginSource(dir: string, manifest: PluginManifest): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  const names: string[] = [PLUGIN_FILES.manifest];
  if (manifest.renderer) names.push(PLUGIN_FILES.renderer, PLUGIN_FILES.styles);
  for (const name of names) {
    const bytes = await readSmallBytes(join(dir, name), fileCap(name) ?? 0);
    if (bytes) files.set(name, bytes);
    else if (name !== PLUGIN_FILES.styles) throw new Error(`${name} is missing, too large or not a regular file.`);
  }
  return files;
}

/** Writes `files` into `<root>/.staging-<id>-<now>`, then swaps it in for `<root>/<id>`. A failure leaves the old version as it was. */
export async function installFiles(
  root: string, id: string, files: ReadonlyMap<string, Buffer>, now: number, ops: { rename?: typeof rename } = {},
): Promise<void> {
  if (!isPluginId(id)) throw new Error("That plugin id is not valid.");
  for (const [name, bytes] of files) {
    const cap = fileCap(name);
    if (cap === null) throw new Error(`${name} is not a file a plugin may have.`);
    if (bytes.length > cap) throw new Error(`${name} is too large.`);
  }
  const mv = ops.rename ?? rename;
  const target = join(root, id);
  const staging = join(root, `.staging-${id}-${now}`);
  const old = join(root, `.old-${id}-${now}`);
  let moved = false;
  try {
    await mkdir(root, { recursive: true });
    await mkdir(staging);
    for (const [name, bytes] of files) await writeFile(join(staging, name), bytes, { flag: "wx" });
    const had = await lstat(target).then(() => true, () => false);
    if (had) {
      await mv(target, old);
      moved = true;
    }
    await mv(staging, target);
  } catch (e) {
    // Roll back with the real rename: the old folder goes home, staging goes away.
    if (moved) await rename(old, target).catch(() => undefined);
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
  if (moved) await rm(old, { recursive: true, force: true }).catch(() => undefined);
}

/** Deletes `<root>/<id>`; when that is a symlink only the link goes. A missing folder is not an error. */
export async function removePluginFolder(root: string, id: string): Promise<void> {
  if (!isPluginId(id)) throw new Error("That plugin id is not valid.");
  const target = join(root, id);
  let st;
  try {
    st = await lstat(target);
  } catch {
    return;
  }
  if (st.isDirectory()) await rm(target, { recursive: true, force: true });
  else await unlink(target);
}
