import { useState } from "react";
import { AI_LIMITS, AI_PRESETS, aiPreset, type AiProfilePatch, type AiProfileView } from "../../shared/ai/profiles";
import { Dropdown } from "../components/common/Dropdown";
import { FormDialog } from "../components/common/FormDialog";
import { TextField } from "../components/common/TextField";
import { TokenField } from "../components/common/TokenField";
import { aiApi } from "../hooks/useAi";
import { errorMessage } from "../utils/errorMessage";
import {
  AI_KEY_MAX, draftOf, draftPatch, draftProblems, keyChange, keyNeedsReentry, newDraft, withPreset, type AiProfileDraft,
} from "./aiProfileDraft";

interface Props {
  /** The profile being edited; null for a new one. */
  profile: AiProfileView | null;
  /** The profile was written (also when only its key then failed). */
  onSaved(id: string): void;
  onClose(): void;
}

interface Change { patch: AiProfilePatch | null; key: string | null | undefined }

const PRESET_OPTIONS = AI_PRESETS.map((p) => ({ value: p.id, label: p.name }));

export function AiProfileDialog({ profile, onSaved, onClose }: Props) {
  // Once a new profile is created it is edited, so trying again after a refused key does not create a second one.
  const [saved, setSaved] = useState(profile);
  const [draft, setDraft] = useState<AiProfileDraft>(() => (profile ? draftOf(profile) : newDraft()));
  const [removeKey, setRemoveKey] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [advancedOpen] = useState(() => !!profile && (profile.temperature !== null || profile.maxOutputTokens !== null
    || (profile.provider !== "openai-compatible" && profile.baseUrl !== "")));

  const set = <K extends keyof AiProfileDraft>(k: K, v: AiProfileDraft[K]) => { setFailure(null); setDraft((d) => ({ ...d, [k]: v })); };
  const preset = aiPreset(draft.preset);
  const compatible = draft.provider === "openai-compatible";
  const problems = draftProblems(draft);
  // An empty required field on a new profile only disables Save.
  const shown = (error: string | undefined, typed: string) => (saved || typed !== "" ? error : undefined);
  const lostKey = keyNeedsReentry(saved, draft);

  const change = (): Change | null => {
    const patch = draftPatch(saved, draft);
    const key = keyChange(saved, draft, removeKey);
    return patch === null && key === undefined ? null : { patch, key };
  };
  const save = async ({ patch, key }: Change): Promise<boolean> => {
    let view = saved;
    try {
      if (patch) {
        view = view ? await aiApi.updateProfile(view.id, patch) : await aiApi.createProfile(patch);
        setSaved(view);
        onSaved(view.id);
      }
    } catch (e) {
      setFailure(errorMessage(e));
      return false;
    }
    if (key === undefined || !view) return true;
    try {
      await aiApi.setKey(view.id, key);
      onSaved(view.id);
      return true;
    } catch (e) {
      setFailure(patch ? `The profile was saved, but the key was not. ${errorMessage(e)}` : errorMessage(e));
      return false;
    }
  };

  const address = (
    <TextField label="Server address" className="form-wide" value={draft.baseUrl} onChange={(v) => set("baseUrl", v)}
      error={shown(problems?.address, draft.baseUrl)} spellCheck={false} inputMode="url"
      placeholder={compatible ? "http://homelab:8000/v1" : "Leave empty to use the provider's own address"} />
  );

  return (
    <FormDialog title={saved ? "Edit profile" : "Add a profile"} size="lg" saveLabel={saved ? "Save changes" : "Add profile"}
      invalid={problems !== null} patch={change} onSave={save} onClose={onClose} formClassName="form-grid">
      {!saved && (
        <div className="form-wide settings-ai-preset">
          <span className="label">Preset</span>
          <Dropdown label="Preset" options={PRESET_OPTIONS} selected={draft.preset} buttonText={preset?.name}
            className="settings-picker settings-ai-scroll" reveal
            onSelect={(id) => { setFailure(null); setDraft((d) => withPreset(d, id)); }} />
          {preset && <p className="hint">{preset.note}</p>}
        </div>
      )}
      <TextField label="Name" data-autofocus value={draft.name} onChange={(v) => set("name", v)}
        error={shown(problems?.name, draft.name)} placeholder={preset?.name} maxLength={AI_LIMITS.name} />
      <TextField label="Model" value={draft.model} onChange={(v) => set("model", v)} error={shown(problems?.model, draft.model)}
        placeholder={preset?.modelHint} spellCheck={false} maxLength={AI_LIMITS.model} />
      {compatible && address}
      <TokenField noun="key" hasToken={!!saved?.hasKey && !lostKey} value={draft.key} onChange={(v) => set("key", v)}
        removed={removeKey} onRemovedChange={setRemoveKey} maxLength={AI_KEY_MAX}
        help={preset && !preset.needsKey ? "This server usually needs no key. A key is stored encrypted and never shown again."
          : "It is stored encrypted and never shown again."} />
      {lostKey && <p className="hint form-wide" role="status">Changing the address removes the saved key. Enter it again.</p>}
      <details className="form-wide settings-ai-advanced" open={advancedOpen || undefined}>
        <summary className="label">Advanced</summary>
        <div className="form-grid">
          {!compatible && address}
          <TextField label="Temperature" value={draft.temperature} onChange={(v) => set("temperature", v)}
            error={problems?.temperature} inputMode="decimal" placeholder="Provider default" />
          <TextField label="Output limit (tokens)" value={draft.maxOutputTokens} onChange={(v) => set("maxOutputTokens", v)}
            error={problems?.maxOutputTokens} inputMode="numeric" placeholder="Provider default" />
        </div>
      </details>
      {failure && <p className="settings-note is-error form-wide" role="alert">{failure}</p>}
    </FormDialog>
  );
}
