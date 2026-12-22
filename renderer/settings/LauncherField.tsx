import type { Settings } from "../../shared/settings";
import { installedFor, type LauncherKind } from "../../shared/launchers";
import { Dropdown } from "../components/common/Dropdown";
import { Field } from "../components/common/Field";
import { useLaunchers } from "../hooks/useProjectRoots";
import { useSetting } from "../hooks/useSettings";
import { launcherChoices, settingFromValue } from "./projectsSettingsModel";

/** One picker for the program a project opens in: the same field for the editor and the terminal. */
export function LauncherField(p: { kind: LauncherKind; settingKey: "editor" | "terminal"; label: string; hint: string }) {
  const [setting, setSetting] = useSetting(p.settingKey);
  const launchers = useLaunchers();
  const installed = launchers ? installedFor(p.kind, launchers) : null;
  const c = launcherChoices(p.kind, window.app.platform, installed, setting);
  return (
    <Field label={p.label} hint={p.hint}>
      <Dropdown label={p.label} options={c.options} selected={c.selected} buttonText={c.buttonText} className="settings-picker"
        onSelect={(v) => setSetting(settingFromValue(v) as Settings["editor" | "terminal"])} />
    </Field>
  );
}
