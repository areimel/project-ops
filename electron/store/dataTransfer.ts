// Export / import / reset of the whole bundle. The dialogs are the shared helpers in features/files.ts.
import { readFile, stat, writeFile } from "node:fs/promises";
import { brand } from "../../shared/brand";
import { pickOpenFile, pickSaveFile } from "../features/files";
import { getWindow } from "../window";
import { invalidateScan } from "../features/projectsScanRun";
import { invalidateUsage } from "../features/usageRun";
import { invalidateNews } from "../features/news/newsRun";
import { pushAll } from "../features/news/newsFeed";
import { newsSourceSpec } from "../../shared/news/sources";
import { newsSourcesStore } from "./newsSources";
import { clearItems, clearSeenAt } from "./newsItems";
import { applyCollections, buildBundle, clearCollections, exportCollections, healBundle, type BundleCollection } from "./bundle";
import { projectsStore, rootsStore } from "./projects";
import { projectSpec, rootSpec } from "../../shared/projects";
import { taskSpec } from "../../shared/tasks/tasks";
import { tasksStore } from "./tasks";
import { forgetRemovedTask } from "../features/tasks";
import { resourceLinkSpec } from "../../shared/resources/links";
import { resourceLinksStore } from "./resources";
import { serviceSpec } from "../../shared/usage/services";
import { servicesStore } from "./services";
import { clearTokens, snapshotTokens } from "./tokens";
import { getSettings, resetSettings, updateSettings } from "./settings";
import { rescanPlugins } from "../features/plugins/plugins";
import { clearPlugins } from "./plugins";
import { getDb, isDbNewer, resetNewerDb } from "./db";
import { resetLegacyNewer } from "./legacyImport";

const targets = (): Record<string, BundleCollection> => ({
  [projectSpec.name]: projectsStore(), [rootSpec.name]: rootsStore(), [resourceLinkSpec.name]: resourceLinksStore(),
  [taskSpec.name]: tasksStore(), [serviceSpec.name]: servicesStore(),
  [newsSourceSpec.name]: newsSourcesStore(),
});

const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const FILTERS = [{ name: "JSON", extensions: ["json"] }];

export async function exportData(): Promise<{ saved: boolean }> {
  const filePath = await pickSaveFile({
    title: "Export data", filters: FILTERS,
    defaultName: `${brand.packageName}-data-${new Date().toISOString().slice(0, 10)}.json`,
  });
  if (!filePath || !getWindow()) return { saved: false };
  await writeFile(filePath, JSON.stringify(buildBundle(getSettings(), exportCollections(targets())), null, 2));
  return { saved: true };
}

/** Replaces only the settings and collections the file contains. The page is updated by the stores' own change pushes. */
export async function importData(): Promise<{ imported: boolean; counts: Record<string, number> }> {
  const path = await pickOpenFile({ title: "Import data", filters: FILTERS });
  if (!path || !getWindow()) return { imported: false, counts: {} };
  if ((await stat(path)).size > MAX_IMPORT_BYTES) throw new Error("That file is too large to be an export from this app.");
  let raw: unknown;
  try { raw = JSON.parse(await readFile(path, "utf8")); } catch { raw = null; }
  if (!getWindow()) return { imported: false, counts: {} };
  const bundle = healBundle(raw);
  if (!bundle) throw new Error(`That file is not an export from ${brand.name}.`);
  invalidateScan();   // a running scan must not write over what is imported
  invalidateUsage();
  invalidateNews();
  forgetRemovedTask();   // an Undo for a task must not outlive the data it came from
  // All or nothing: a newer-version collection refuses before any write; a failed write (or settings update)
  // puts back the collections already replaced (and the service tokens their delete cascaded away), then throws.
  const counts = applyCollections(bundle, targets(), () => updateSettings(bundle.settings), snapshotTokens);
  // A source that kept its id may point at another feed now, and the cache cannot tell: it is refetched instead.
  if (newsSourceSpec.name in counts) clearItems();
  pushAll();
  return { imported: true, counts };
}

/**
 * Data reset: every collection (projects, scan folders, resource links, tasks) is cleared and the settings deleted; a running scan is dropped first; the change is pushed to the renderer by the listener. The window position and the log files are kept on purpose.
 */
export function resetData(): void {
  invalidateScan();
  invalidateUsage();
  invalidateNews();
  forgetRemovedTask();
  if (isDbNewer()) resetNewerDb();   // a database from a newer version is moved aside whole, never edited
  resetLegacyNewer(getDb(), Date.now());   // legacy files from a newer version are moved aside, not imported later
  clearCollections(targets());
  clearTokens();
  clearItems();
  clearSeenAt();
  clearPlugins();   // rows and data go; Restricted mode is back on
  void rescanPlugins();   // the folders come back as disabled rows
  // A failed settings clear throws (RESET_FAILED) after the data went, so the page is told either way.
  try { resetSettings(); } finally { pushAll(); }
}
