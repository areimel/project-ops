import { resolveMode, variantOptions } from "../../shared/theme";
import type { Settings } from "../../shared/settings";
import { Dropdown } from "../components/common/Dropdown";
import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useSettings } from "../hooks/useSettings";
import { useSystemDark, useThemeEntries } from "../theme/useTheme";
import { modeFromSwitch, modeFromSystemToggle, patchForVariant, selectedVariant } from "./themeControlsModel";

function useSave() {
  const [, update] = useSettings();
  return (patch: Partial<Settings>) => { update(patch).catch((e: unknown) => console.error("Could not save settings:", e)); };
}

/** Dark mode and follow system. */
export function ModeFields({ compact }: { compact?: boolean }) {
  const [settings] = useSettings();
  const systemDark = useSystemDark();
  const mode = resolveMode(settings.mode, systemDark);
  const save = useSave();
  const hint = (text: string) => (compact ? undefined : text);
  return (
    <>
      <Field label="Dark mode" hint={settings.mode === "system" ? hint("Follows your system. Turn off Follow system to choose.") : undefined}>
        <Switch label="Dark mode" checked={mode === "dark"} disabled={settings.mode === "system"}
          onChange={(on) => save({ mode: modeFromSwitch(on) })} />
      </Field>
      <Field label="Follow system" hint={hint("Uses your operating system's light or dark setting.")}>
        <Switch label="Follow system" checked={settings.mode === "system"}
          onChange={(on) => save({ mode: modeFromSystemToggle(on, systemDark) })} />
      </Field>
    </>
  );
}

/** The theme for each mode. */
export function ThemeFields() {
  const [settings] = useSettings();
  const save = useSave();
  const entries = useThemeEntries();
  const light = selectedVariant(settings, "light", entries);
  const dark = selectedVariant(settings, "dark", entries);
  const lightOptions = variantOptions("light", entries, light);
  const darkOptions = variantOptions("dark", entries, dark);
  const labelOf = (options: { value: string; label: string }[], key: string) => options.find((o) => o.value === key)?.label ?? key;
  return (
    <>
      <Field label="Light theme">
        <Dropdown label="Light theme" options={lightOptions} selected={light} buttonText={labelOf(lightOptions, light)}
          onSelect={(k) => save(patchForVariant("light", k))} />
      </Field>
      <Field label="Dark theme">
        <Dropdown label="Dark theme" options={darkOptions} selected={dark} buttonText={labelOf(darkOptions, dark)}
          onSelect={(k) => save(patchForVariant("dark", k))} />
      </Field>
    </>
  );
}

/** Dark mode, follow system, and the theme for each mode. Used in the header's Appearance panel. */
export function ThemeControls({ compact }: { compact?: boolean }) {
  return (
    <div className={`settings-theme-controls ${compact ? "is-compact" : ""}`.trim()}>
      <ModeFields compact={compact} />
      <ThemeFields />
    </div>
  );
}
