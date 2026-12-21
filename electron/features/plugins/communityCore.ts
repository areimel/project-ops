// Community plugins, pure part: the list as the page sees it, and the download checks (no electron, no fs).
import { createHash } from "node:crypto";
import { PLUGIN_FILES, healManifest, pluginKind } from "../../../shared/plugins/manifest";
import { compareVersions, isNewer } from "../../../shared/update";
import type { PluginManifest } from "../../../shared/plugins/manifest";
import type { CommunityPluginView } from "../../../shared/plugins/view";
import type { RegistryEntry } from "../../../shared/plugins/registry";

export const COMMUNITY_LIST_MAX_BYTES = 524288;

export function communityViews(
  list: readonly RegistryEntry[], installed: ReadonlyMap<string, string>, appVersion: string,
): CommunityPluginView[] {
  return list.map((e) => {
    const needsApp = compareVersions(e.minAppVersion, appVersion) > 0;
    const installedVersion = installed.get(e.id) ?? null;
    return {
      id: e.id, name: e.name, author: e.author, description: e.description, version: e.version, kind: e.kind,
      state: needsApp ? "needs-app" : "ok",
      reason: needsApp ? `Needs Project Ops ${e.minAppVersion} or later.` : "",
      installedVersion,
      update: installedVersion !== null && isNewer(e.version, installedVersion),
    };
  });
}

const mismatch = "The downloaded plugin does not match the community list, so nothing was installed.";

/** Fetch every listed file in order, one at a time, and check size and SHA-256 and then the manifest. Throws an owner-readable Error. */
export async function downloadAndCheck(
  entry: RegistryEntry, fetchFile: (name: string, maxBytes: number) => Promise<Buffer>,
): Promise<{ files: Map<string, Buffer>; manifest: PluginManifest }> {
  const files = new Map<string, Buffer>();
  for (const f of entry.files) {
    const buf = await fetchFile(f.name, f.size);
    if (buf.length > f.size) throw new Error(`${f.name} is larger than the community list says, so nothing was installed.`);
    const hash = createHash("sha256").update(buf).digest("hex");
    if (buf.length !== f.size || hash !== f.sha256) throw new Error(`${f.name} does not match the community list, so nothing was installed.`);
    files.set(f.name, buf);
  }
  const text = files.get(PLUGIN_FILES.manifest);
  if (!text) throw new Error(mismatch);
  let parsed: unknown;
  try { parsed = JSON.parse(text.toString("utf8")); } catch { throw new Error(mismatch); }
  const healed = healManifest(parsed);
  if (!healed.ok) throw new Error(mismatch);
  const m = healed.manifest;
  if (m.id !== entry.id || m.version !== entry.version || pluginKind(m) !== entry.kind) throw new Error(mismatch);
  return { files, manifest: m };
}
