import { useEffect, useMemo, useRef, type ComponentType } from "react";
import { useFeature } from "../hooks/useFeatures";
import { usePluginSettingsSections } from "../shell/registry/appRegistry";
import { useShell } from "../shell/ShellContext";
import { AboutSection } from "./AboutSection";
import { AiSection } from "./AiSection";
import { AppearanceSection } from "./AppearanceSection";
import { DataSection } from "./DataSection";
import { FeaturesSection } from "./FeaturesSection";
import { GeneralSection } from "./GeneralSection";
import { NewsSection } from "./NewsSection";
import { PluginsSection } from "./PluginsSection";
import { ProjectsSection } from "./ProjectsSection";
import { SettingsNav } from "./SettingsNav";
import { SettingsSection } from "./SettingsSection";
import { PLUGIN_PAGE_PREFIX, resolvePage, settingsPages } from "./settingsPagesModel";
import "./settings.css";

const BUILT_IN: Record<string, ComponentType> = {
  general: GeneralSection, projects: ProjectsSection, appearance: AppearanceSection, features: FeaturesSection,
  plugins: PluginsSection, ai: AiSection, news: NewsSection, data: DataSection, about: AboutSection,
};

/** The `settings` route: a sub-nav and one page of ruled sections. Quiet, and the same on every theme. */
export function SettingsScreen() {
  const { route, navigate } = useShell();
  const newsOn = useFeature("news");
  const aiOn = useFeature("ai");
  const pluginSections = usePluginSettingsSections();
  const requested = route.view === "settings" ? route.page : "general";
  const entries = useMemo(
    () => settingsPages({ newsOn, aiOn, plugins: pluginSections.map((s) => ({ pluginId: s.pluginId, name: s.pluginName })) }),
    [newsOn, aiOn, pluginSections],
  );
  const page = resolvePage(requested, entries);
  const entry = entries.find((e) => e.id === page);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => { content.current?.scrollTo({ top: 0 }); }, [page]);

  const Page = BUILT_IN[page];
  return (
    <div className="app-root settings settings-screen">
      <SettingsNav entries={entries} active={page} onSelect={(id) => navigate({ type: "settings", page: id })} />
      <div className="settings-content" ref={content}>
        <div className={`settings-sheet${Page ? " is-single" : ""}`}>
          <h1>{entry?.label ?? "General"}</h1>
          {Page ? <Page /> : pluginSections.filter((s) => `${PLUGIN_PAGE_PREFIX}${s.pluginId}` === page).map((s, i) => (
            <SettingsSection key={`${s.pluginId}:${i}`} id={`set-plugin-${s.pluginId}-${i}`} title={s.title}><s.component /></SettingsSection>
          ))}
        </div>
      </div>
    </div>
  );
}
