import { useEffect, useState } from "react";
import { CONTRASTS, resolveMode, type Contrast } from "../../shared/theme";
import type { ModeSetting, Settings } from "../../shared/settings";
import { Icon } from "../components/common/Icon";
import { Button } from "../components/common/Button";
import { Field } from "../components/common/Field";
import { Segmented } from "../components/common/Segmented";
import { TextField } from "../components/common/TextField";
import { useSettings } from "../hooks/useSettings";
import { useSystemDark } from "../theme/useTheme";
import { accentIsHardToRead, normalizeHex } from "./themeTokens";
import { SettingsSection } from "./SettingsSection";

const MODES: { value: ModeSetting; label: string }[] = [
  { value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" },
];
const CONTRAST_OPTIONS: { value: Contrast; label: string }[] = CONTRASTS.map((c) => ({ value: c.id, label: c.name }));

export function AppearanceSection() {
  const [settings, update] = useSettings();
  const dark = useSystemDark();
  const mode = resolveMode(settings.mode, dark);
  // The theme's own accent and surface, read from the page once the theme has been applied.
  const [themed, setThemed] = useState({ accent: "", surface: "" });
  useEffect(() => {
    const cs = getComputedStyle(document.documentElement);
    setThemed({ accent: cs.getPropertyValue("--accent").trim(), surface: cs.getPropertyValue("--surface").trim() });
  }, [settings.lightTheme, settings.darkTheme, mode, settings.accent, settings.lightContrast, settings.darkContrast]);
  const shown = settings.accent ?? themed.accent;

  const save = (patch: Partial<Settings>) => { update(patch).catch((e: unknown) => console.error("Could not save settings:", e)); };

  // The hex field holds what the person is typing; it only saves once it is a full colour.
  const [draft, setDraft] = useState(shown);
  useEffect(() => { setDraft(shown); }, [shown]);
  const invalid = draft.trim() !== "" && normalizeHex(draft) === null;
  const onHex = (v: string) => {
    setDraft(v);
    const hex = /^#?[0-9a-f]{6}$/i.test(v.trim()) ? normalizeHex(v) : null;   // three-digit forms wait for blur
    if (hex && hex !== settings.accent) save({ accent: hex });
  };
  const onBlur = () => {
    const hex = normalizeHex(draft);
    if (hex && hex !== settings.accent) save({ accent: hex });
    else setDraft(shown);
  };

  return (
    <SettingsSection id="set-appearance" title="Appearance">
      <Field label="Mode" hint="System follows your operating system.">
        <Segmented<ModeSetting> label="Mode" options={MODES} value={settings.mode} onChange={(m) => save({ mode: m })} />
      </Field>
      <Field label="Light style" hint="Hard is bolder; soft is easier on the eyes.">
        <Segmented<Contrast> label="Light style" options={CONTRAST_OPTIONS} value={settings.lightContrast}
          onChange={(c) => save({ lightContrast: c })} />
      </Field>
      <Field label="Dark style">
        <Segmented<Contrast> label="Dark style" options={CONTRAST_OPTIONS} value={settings.darkContrast}
          onChange={(c) => save({ darkContrast: c })} />
      </Field>
      <Field label="Accent" hint="Replaces the orange accent.">
        <div className="settings-accent-control">
          <div className="settings-accent-row">
            <input type="color" className="settings-accent-swatch" aria-label="Accent colour" value={shown}
              onChange={(e) => save({ accent: e.target.value })} />
            <TextField label="Accent hex colour" hideLabel className="settings-accent-hex" value={draft} maxLength={7} spellCheck={false}
              invalid={invalid} onChange={onHex} onBlur={onBlur} />
            <Button variant="quiet" disabled={settings.accent === null} onClick={() => save({ accent: null })}>Use default accent</Button>
          </div>
          {invalid && <p className="settings-note is-error" role="alert">Enter a hex colour such as #3366cc.</p>}
          {!invalid && settings.accent && accentIsHardToRead(settings.accent, themed.surface) && (
            <p className="settings-note is-warning" role="status">
              <Icon name="warning" size={16} />
              This accent is hard to read on the current background.
            </p>
          )}
        </div>
      </Field>
    </SettingsSection>
  );
}
