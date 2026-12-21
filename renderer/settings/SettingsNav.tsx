import { Icon } from "../components/common/Icon";
import type { SettingsPageEntry } from "./settingsPagesModel";

/** The Settings sub-nav: one button per page, plugin pages under their own heading. */
export function SettingsNav({ entries, active, onSelect }: { entries: readonly SettingsPageEntry[]; active: string; onSelect: (id: string) => void }) {
  const button = (e: SettingsPageEntry) => (
    <button key={e.id} type="button" className="settings-nav-link" aria-current={e.id === active ? "page" : undefined} onClick={() => onSelect(e.id)}>
      <Icon name={e.icon} size={18} />
      <span className="settings-nav-name label">{e.label}</span>
    </button>
  );
  const app = entries.filter((e) => e.group === "app");
  const plugin = entries.filter((e) => e.group === "plugin");
  return (
    <nav className="settings-nav" aria-label="Settings pages">
      {app.map(button)}
      {plugin.length > 0 && <p className="settings-nav-heading label">Plugin settings</p>}
      {plugin.map(button)}
    </nav>
  );
}
