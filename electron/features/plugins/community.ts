// The community list in main: read plugins/registry.json from the source repository and install one listed plugin.
// The pure checks are in communityCore.ts and the folder swap is in pluginFiles.ts; this file only wires them.
import { app } from "electron";
import { isFeatureOn } from "../../../shared/features";
import { REGISTRY_URL, parseRegistry, registryFileUrl } from "../../../shared/plugins/registry";
import type { RegistryEntry } from "../../../shared/plugins/registry";
import type { CommunityPluginView } from "../../../shared/plugins/view";
import { getSettings } from "../../store/settings";
import { getWindow } from "../../window";
import { log } from "../logger";
import { COMMUNITY_LIST_MAX_BYTES, communityViews, downloadAndCheck } from "./communityCore";
import { installFiles } from "./pluginFiles";
import { fetchPluginBytes } from "./pluginRemote";
import { SAFE_MODE_TEXT } from "./pluginRulesCore";
import {
  commitInstall, installedVersions, isPluginsRestricted, isSafeMode, pluginsRoot, rescanPlugins, runPluginChange,
} from "./plugins";

const OFF_TEXT = "Community plugins are switched off. Turn them on in Settings > Features.";
const RESTRICTED_TEXT = "Turn Restricted mode off first: code plugins cannot run while it is on.";
const UNREADABLE = "The community list could not be read. Try again later.";

function requireOn(): void {
  if (!isFeatureOn("community-plugins", getSettings().features)) throw new Error(OFF_TEXT);
  if (isSafeMode()) throw new Error(SAFE_MODE_TEXT);
}

async function fetchList(): Promise<RegistryEntry[]> {
  const bytes = await fetchPluginBytes(REGISTRY_URL, COMMUNITY_LIST_MAX_BYTES);
  let json: unknown;
  try {
    json = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error(UNREADABLE);
  }
  return parseRegistry(json);
}

export async function listCommunity(): Promise<CommunityPluginView[]> {
  requireOn();
  const list = await fetchList();
  return communityViews(list, installedVersions(), app.getVersion());
}

export async function installCommunity(id: string): Promise<void> {
  requireOn();
  await runPluginChange(async () => {
    const entry = (await fetchList()).find((e) => e.id === id);
    if (!entry) throw new Error("That plugin is no longer in the community list.");
    const [view] = communityViews([entry], installedVersions(), app.getVersion());
    if (view?.state === "needs-app") throw new Error(view.reason);
    if (entry.kind === "code" && isPluginsRestricted()) throw new Error(RESTRICTED_TEXT);

    const { files } = await downloadAndCheck(entry, (name, max) => fetchPluginBytes(registryFileUrl(id, name), max));

    // The dialog-free window may have closed, and Restricted mode may have changed, during the downloads.
    if (!getWindow()) throw new Error("The window was closed, so nothing was installed.");
    requireOn();
    if (entry.kind === "code" && isPluginsRestricted()) throw new Error(RESTRICTED_TEXT);

    const now = Date.now();
    await installFiles(pluginsRoot(), id, files, now);
    commitInstall(id, entry.version, "community", now);
    log.info("plugins", `Installed ${id} ${entry.version} from the community list.`);
    await rescanPlugins();
  });
}
