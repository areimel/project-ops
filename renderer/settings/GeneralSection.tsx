import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useSetting } from "../hooks/useSettings";
import { LauncherField } from "./LauncherField";
import { ModeFields } from "./ThemeControls";
import { SettingsSection } from "./SettingsSection";
import { UpdatesField } from "./UpdatesField";

/** The everyday options: light or dark, the programs a project opens in, the tray and updates. */
export function GeneralSection() {
  const [closeToTray, setCloseToTray] = useSetting("closeToTray");
  return (
    <SettingsSection id="set-general" title="General">
      <ModeFields />
      <LauncherField kind="editor" settingKey="editor" label="Code editor" hint="Used by Open in editor." />
      <LauncherField kind="terminal" settingKey="terminal" label="Terminal" hint="Used by Open in terminal." />
      <Field label="Close to tray" hint="Closing the window keeps the app running in the tray. Needs a visible tray icon.">
        <Switch label="Close to tray" checked={closeToTray} onChange={setCloseToTray} />
      </Field>
      <UpdatesField />
    </SettingsSection>
  );
}
