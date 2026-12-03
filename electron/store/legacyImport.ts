// Electron side of the one-time JSON import: reads the legacy files in userData, then moves them aside.
import { app } from "electron";
import { renameSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { noteSpec } from "../../shared/notes/notes";
import { projectSpec } from "../../shared/projects/record";
import { rootSpec } from "../../shared/projects/roots";
import { resourceLinkSpec } from "../../shared/resources/links";
import { taskSpec } from "../../shared/tasks/tasks";
import type { CollectionSpec } from "../../shared/collections/base";
import { log } from "../features/logger";
import { readJsonFile } from "./jsonStore";
import { importLegacy, planRenames, resetLegacyNewerFiles } from "./legacyImportCore";

const SPECS: CollectionSpec<unknown>[] = [rootSpec, projectSpec, resourceLinkSpec, noteSpec, taskSpec] as CollectionSpec<unknown>[];
const newer = new Set<string>();

function reader(file: string): () => unknown {
  return () => {
    const r = readJsonFile(file);
    if (r.status === "unreadable") throw r.error;
    return r.status === "ok" ? r.value : undefined;
  };
}

/** Imports the old JSON files once (markers live in the database), then renames them. Newer files are left alone. */
export function runLegacyImport(db: DatabaseSync): void {
  const sources = SPECS.map((spec) => ({ name: spec.name, spec, read: reader(`${spec.name}.json`) }));
  const result = importLegacy(db, sources, { read: reader("settings.json") });
  for (const n of result.newer) newer.add(n);
  const dir = app.getPath("userData");
  for (const { from, to } of planRenames(result, Date.now())) {
    try {
      renameSync(join(dir, from), join(dir, to));
    } catch (e) {
      log.warn("store", `Could not rename ${from}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

/** True when `<name>.json` was saved by a newer version of the app and was left in place. */
export function isLegacyNewer(name: string): boolean {
  return newer.has(name);
}

/** Reset: files left in place because a newer version wrote them are moved aside and never imported. */
export function resetLegacyNewer(db: DatabaseSync, now: number): void {
  const dir = app.getPath("userData");
  resetLegacyNewerFiles(db, newer, now, (from, to) => renameSync(join(dir, from), join(dir, to)), (m) => log.warn("store", m));
}
