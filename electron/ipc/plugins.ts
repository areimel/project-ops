import { installCommunity, listCommunity } from "../features/plugins/community";
import {
  disableAllPluginRows, getData, installFromFolder, openAuthor, openPluginsFolder, removePlugin, reportActivation, setData, setEnabled, setRestrictedMode,
} from "../features/plugins/pluginInstall";
import { listPluginThemes, listPlugins, onPluginsChanged, pluginsState } from "../features/plugins/plugins";
import { handle, emit } from "./handle";
import { v } from "./validate";

// A plugin is named by its id (v.pluginId); the one raw argument is the data a plugin saves, which goes straight
// into encodePluginData (JSON, at most 1 MB). No channel takes a path, a URL or a command: folders come from the dialog in main.
export function register(): void {
  onPluginsChanged(() => emit("plugins:changed", null));
  handle("plugins:list", v.none, () => listPlugins());
  handle("plugins:themes", v.none, () => listPluginThemes());
  handle("plugins:state", v.none, () => pluginsState());
  handle("plugins:set-restricted", v.args(v.bool), (on) => setRestrictedMode(on));
  handle("plugins:set-enabled", v.args(v.pluginId, v.bool), (id, on) => setEnabled(id, on));
  handle("plugins:disable-all", v.none, () => disableAllPluginRows());
  handle("plugins:install-folder", v.none, () => installFromFolder());
  handle("plugins:remove", v.args(v.pluginId), (id) => removePlugin(id));
  handle("plugins:open-folder", v.none, () => openPluginsFolder());
  handle("plugins:open-author", v.args(v.pluginId), (id) => openAuthor(id));
  handle("plugins:data-get", v.args(v.pluginId), (id) => getData(id));
  handle("plugins:data-set", v.args(v.pluginId, v.raw), (id, value) => setData(id, value));
  handle("plugins:activation", v.args(v.pluginId, v.oneOf(["start", "ok", "failed"] as const), v.line({ max: 2000 })), (id, report, message) => reportActivation(id, report, message));
  handle("plugins:community", v.none, () => listCommunity());
  handle("plugins:community-install", v.args(v.pluginId), (id) => installCommunity(id));
}
