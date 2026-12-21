import { useCallback, useEffect, useState } from "react";
import type { CommunityPluginView, PluginsState } from "../../shared/plugins/view";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { Dialog } from "../components/common/Dialog";
import { List, ListRow } from "../components/common/List";
import { Spinner } from "../components/common/Spinner";
import { useAttempt } from "../hooks/useAttempt";
import { pluginsApi } from "../hooks/usePlugins";
import { errorMessage } from "../utils/errorMessage";
import { communityAction } from "./pluginsSectionModel";

type Load = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; list: CommunityPluginView[] };

/** Settings > Plugins > Browse community plugins. Main asks before it installs; a cancelled prompt just leaves the row as it was. */
export function CommunityPluginsDialog({ state, onClose }: { state: PluginsState; onClose(): void }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const attempt = useAttempt();

  const reload = useCallback(async (isAlive: () => boolean) => {
    try {
      const list = await pluginsApi.community();
      if (isAlive()) setLoad({ status: "ready", list });
    } catch (e) {
      if (isAlive()) setLoad({ status: "error", error: errorMessage(e) });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void reload(() => alive);
    return () => { alive = false; };
  }, [reload]);

  const install = async (c: CommunityPluginView) => {
    if (await attempt(() => pluginsApi.communityInstall(c.id))) await reload(() => true);
  };

  return (
    <Dialog title="Community plugins" onClose={onClose} size="lg" footer={<Button variant="quiet" onClick={onClose}>Close</Button>}>
      {load.status === "loading" && <Spinner label="Loading the community list" />}
      {load.status === "error" && <p className="settings-note is-error">{load.error}</p>}
      {load.status === "ready" && load.list.length === 0 && <p className="settings-muted">The community list is empty.</p>}
      {load.status === "ready" && load.list.length > 0 && (
        <List label="Community plugins">
          {load.list.map((c) => {
            const act = communityAction(c, state);
            return (
              <ListRow
                key={c.id}
                wrap
                title={
                  <span className="settings-plugins-title">
                    <span className="settings-plugins-name">{c.name}</span>
                    <span className="settings-muted">v{c.version}</span>
                    <Badge variant="outline">{c.kind === "code" ? "Runs code" : "Data only"}</Badge>
                  </span>
                }
                secondary={
                  <span className="settings-plugins-body">
                    {c.author && <span className="settings-muted">By {c.author}</span>}
                    {c.description && <span>{c.description}</span>}
                    {act.disabled && act.hint && <span className="settings-muted">{act.hint}</span>}
                  </span>
                }
                trailing={<Button variant="quiet" disabled={act.disabled} onClick={() => void install(c)}>{act.label}</Button>}
              />
            );
          })}
        </List>
      )}
    </Dialog>
  );
}
