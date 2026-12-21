import { BUILTIN_THEME_ENTRIES, resolveMode, variantOptions } from "../../shared/theme";
import type { Settings } from "../../shared/settings";
import { Dropdown } from "../components/common/Dropdown";
import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useSettings } from "../hooks/useSettings";
import { useSystemDark } from "../theme/useTheme";
import { modeFromSwitch, modeFromSystemToggle, patchForVariant, selectedVariant } from "./themeControlsModel";

/** Dark mode, follow system, and the theme for each mode. Used in Settings and in the header's Appearance panel. */
export function ThemeControls({ compact }: { compact?: boolean }) {
  const [settings, update] = useSettings();
  const systemDark = useSystemDark();
  const mode = resolveMode(settings.mode, systemDark);
  const save = (patch: Partial<Settings>) => { update(patch).catch((e: unknown) => console.error("Could not save settings:", e)); };
  const hint = (text: string) => (compact ? undefined : text);
  const light = selectedVariant(settings, "light", BUILTIN_THEME_ENTRIES);
  const dark = selectedVariant(settings, "dark", BUILTIN_THEME_ENTRIES);
  const lightOptions = variantOptions("light", BUILTIN_THEME_ENTRIES, light);
  const darkOptions = variantOptions("dark", BUILTIN_THEME_ENTRIES, dark);
  const labelOf = (options: { value: string; label: string }[], key: string) => options.find((o) => o.value === key)?.label ?? key;

  return (
    <div className={`settings-theme-controls ${compact ? "is-compact" : ""}`.trim()}>
      <Field label="Dark mode" hint={settings.mode === "system" ? hint("Follows your system. Turn off Follow system to choose.") : undefined}>
        <Switch label="Dark mode" checked={mode === "dark"} disabled={settings.mode === "system"}
          onChange={(on) => save({ mode: modeFromSwitch(on) })} />
      </Field>
      <Field label="Follow system" hint={hint("Uses your operating system's light or dark setting.")}>
        <Switch label="Follow system" checked={settings.mode === "system"}
          onChange={(on) => save({ mode: modeFromSystemToggle(on, systemDark) })} />
      </Field>
      <Field label="Light theme">
        <Dropdown label="Light theme" options={lightOptions} selected={light} buttonText={labelOf(lightOptions, light)}
          onSelect={(k) => save(patchForVariant("light", k))} />
      </Field>
      <Field label="Dark theme">
        <Dropdown label="Dark theme" options={darkOptions} selected={dark} buttonText={labelOf(darkOptions, dark)}
          onSelect={(k) => save(patchForVariant("dark", k))} />
      </Field>
    </div>
  );
}
