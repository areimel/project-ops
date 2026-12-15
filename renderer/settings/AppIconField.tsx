import type { AppIconId } from "../../shared/appIcon";
import { Field } from "../components/common/Field";
import { Segmented } from "../components/common/Segmented";
import { APP_ICON_OPTIONS } from "./appIconOptions";

interface Props {
  value: AppIconId;
  onChange: (id: AppIconId) => void;
}

/** Settings > Appearance: the app's icon in the dock, the taskbar and the tray (main applies it: electron/features/appIcon.ts). */
export function AppIconField({ value, onChange }: Props) {
  return (
    <Field label="App icon" hint="The icon in the dock, the taskbar and the tray. The dock may only change after a restart.">
      <Segmented label="App icon" options={APP_ICON_OPTIONS} value={value} onChange={onChange} />
    </Field>
  );
}
