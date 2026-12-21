import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useFeature } from "../hooks/useFeatures";
import { useSetting } from "../hooks/useSettings";
import { usePluginSettingsSections } from "../shell/registry/appRegistry";
import { AboutSection } from "./AboutSection";
import { AppearanceSection } from "./AppearanceSection";
import { DataSection } from "./DataSection";
import { FeaturesSection } from "./FeaturesSection";
import { NewsSection } from "./NewsSection";
import { PluginsSection } from "./PluginsSection";
import { ProjectsSection } from "./ProjectsSection";
import { SettingsSection } from "./SettingsSection";
import "./settings.css";

function BehaviourSection() {
  const [closeToTray, setCloseToTray] = useSetting("closeToTray");
  return (
    <SettingsSection id="set-behaviour" title="Behaviour">
      <Field label="Close to tray" hint="Closing the window keeps the app running in the tray. Needs a visible tray icon.">
        <Switch label="Close to tray" checked={closeToTray} onChange={setCloseToTray} />
      </Field>
    </SettingsSection>
  );
}

/** The `settings` route: one column of ruled sections. Quiet, and the same on every theme. */
export function SettingsScreen() {
  const newsOn = useFeature("news");
  const pluginSections = usePluginSettingsSections();
  return (
    <div className="app-root settings">
      <div className="settings-sheet">
        <h1>Settings</h1>
        <ProjectsSection />
        <AppearanceSection />
        <FeaturesSection />
        <PluginsSection />
        {newsOn && <NewsSection />}
        <BehaviourSection />
        <DataSection />
        <AboutSection />
        {pluginSections.map((s, i) => (
          <SettingsSection key={`${s.pluginId}:${i}`} id={`set-plugin-${s.pluginId}-${i}`} title={s.title}><s.component /></SettingsSection>
        ))}
      </div>
    </div>
  );
}
