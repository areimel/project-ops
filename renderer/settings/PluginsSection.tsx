import { useState } from "react";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";
import { Field } from "../components/common/Field";
import { List } from "../components/common/List";
import { Switch } from "../components/common/Switch";
import { useAttempt } from "../hooks/useAttempt";
import { useFeature } from "../hooks/useFeatures";
import { pluginsApi, usePlugins, usePluginsState } from "../hooks/usePlugins";
import { useRunStatus } from "../plugins/runtimeStore";
import { CommunityPluginsDialog } from "./CommunityPluginsDialog";
import { PluginRow } from "./PluginRow";
import { SAFE_NOTICE, sortPlugins, switchedOffText, updatesText } from "./pluginsSectionModel";
import { SettingsSection } from "./SettingsSection";
import "./plugins.css";

/** Settings > Plugins: Restricted mode, what is installed, and how to add more. Main asks before anything risky; this section never decides. */
export function PluginsSection() {
  const state = usePluginsState();
  const { plugins, status, error } = usePlugins();
  const run = useRunStatus();
  const community = useFeature("community-plugins");
  const attempt = useAttempt();
  const [browsing, setBrowsing] = useState(false);
  const list = sortPlugins(plugins);

  return (
    <SettingsSection id="set-plugins" title="Plugins">
      <Field label="Restricted mode" hint="While on, only plugins that add data such as themes are used. Plugins that run code can read and change everything the app can.">
        <Switch label="Restricted mode" checked={state.restricted} disabled={state.safeMode}
          onChange={(on) => void attempt(() => pluginsApi.setRestricted(on))} />
      </Field>
      {state.safeMode && (
        <>
          <p className="settings-note settings-plugins-safe">{SAFE_NOTICE}</p>
          <div className="btn-row">
            <Button variant="quiet" onClick={() => void attempt(() => pluginsApi.disableAll(), switchedOffText)}>Switch every plugin off</Button>
          </div>
        </>
      )}
      {status === "error" && error && <p className="settings-note is-error">{error}</p>}
      {list.length > 0 ? (
        <List label="Installed plugins" className="settings-plugins-list">
          {list.map((p) => <PluginRow key={p.id} plugin={p} state={state} run={run[p.id]} />)}
        </List>
      ) : status !== "loading" && !state.safeMode && (
        <EmptyState icon="package" title="No plugins installed" body="Choose Install from folder, or put a plugin folder in the plugins folder." />
      )}
      <div className="btn-row">
        <Button variant="quiet" icon="plus" disabled={state.safeMode}
          onClick={() => void attempt(() => pluginsApi.installFolder(), (r) => (r ? `Installed ${r.name}` : null))}>Install from folder</Button>
        <Button variant="quiet" icon="folder" onClick={() => void attempt(() => pluginsApi.openFolder())}>Open plugins folder</Button>
        {community && <Button variant="quiet" disabled={state.safeMode} onClick={() => setBrowsing(true)}>Browse community plugins</Button>}
        {community && (
          <Button variant="quiet" icon="reload" disabled={state.safeMode}
            onClick={() => void attempt(() => pluginsApi.community(), (l) => updatesText(l))}>Check for updates</Button>
        )}
      </div>
      {browsing && <CommunityPluginsDialog state={state} onClose={() => setBrowsing(false)} />}
    </SettingsSection>
  );
}
