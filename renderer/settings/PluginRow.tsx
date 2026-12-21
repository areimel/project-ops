import type { PluginsState, PluginView } from "../../shared/plugins/view";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { ListRow } from "../components/common/List";
import { Switch } from "../components/common/Switch";
import { useAttempt } from "../hooks/useAttempt";
import { pluginsApi } from "../hooks/usePlugins";
import type { RunStatus } from "../plugins/runtimeStore";
import { pluginRowModel } from "./pluginsSectionModel";

/** One installed plugin. Every confirm (enabling code, removing) is main's native prompt; this row only calls and shows the result. */
export function PluginRow({ plugin: p, state, run }: { plugin: PluginView; state: PluginsState; run: RunStatus | undefined }) {
  const attempt = useAttempt();
  const m = pluginRowModel(p, state, run);
  const notes = [m.warningsText, m.mainPartNote, m.keysNote, m.timeText].filter(Boolean);
  return (
    <ListRow
      wrap
      title={
        <span className="settings-plugins-title">
          <span className="settings-plugins-name">{p.name}</span>
          <span className="settings-muted">v{p.version}</span>
          <Badge variant="outline">{m.badge}</Badge>
        </span>
      }
      secondary={
        <span className="settings-plugins-body">
          {p.author && (
            <span className="settings-muted">
              {"By "}
              {p.hasAuthorUrl
                ? <Button variant="link" onClick={() => void attempt(() => pluginsApi.openAuthor(p.id))}>{p.author}</Button>
                : p.author}
            </span>
          )}
          {p.description && <span>{p.description}</span>}
          {m.stateText && <span className={m.stateTone === "danger" ? "settings-plugins-state is-error" : "settings-plugins-state"}>{m.stateText}</span>}
          {notes.map((n) => <span key={n} className="settings-muted">{n}</span>)}
          {m.switchDisabled && m.switchHint && <span className="settings-muted">{m.switchHint}</span>}
        </span>
      }
      trailing={
        <span className="settings-plugins-actions">
          <Switch label={`Enable ${p.name}`} checked={m.switchOn} disabled={m.switchDisabled}
            onChange={(on) => void attempt(() => pluginsApi.setEnabled(p.id, on))} />
          <Button variant="quiet" icon="trash" disabled={state.safeMode} onClick={() => void attempt(() => pluginsApi.remove(p.id))}>Remove</Button>
        </span>
      }
    />
  );
}
