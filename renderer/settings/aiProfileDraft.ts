// The AI profile dialog's form state and the patch it sends. Messages come from aiProfilePatchProblem, so the page
// and main refuse the same things; values are compared after the same healing main applies.
import { aiOriginChanged } from "../../shared/ai/address";
import {
  AI_PRESETS, aiPreset, aiProfilePatchProblem, healAiProfilePatch,
  type AiProfilePatch, type AiProfileView, type AiProvider,
} from "../../shared/ai/profiles";

export const AI_KEY_MAX = 512;

export interface AiProfileDraft {
  preset: string; provider: AiProvider; name: string; baseUrl: string; model: string;
  temperature: string; maxOutputTokens: string;   // as typed; "" = the provider's default
  key: string;
}

export function newDraft(presetId: string = AI_PRESETS[0].id): AiProfileDraft {
  const p = aiPreset(presetId) ?? AI_PRESETS[0];
  return { preset: p.id, provider: p.provider, name: "", baseUrl: p.baseUrl, model: "", temperature: "", maxOutputTokens: "", key: "" };
}

export function draftOf(p: AiProfileView): AiProfileDraft {
  return {
    preset: p.preset, provider: p.provider, name: p.name, baseUrl: p.baseUrl, model: p.model,
    temperature: p.temperature === null ? "" : String(p.temperature),
    maxOutputTokens: p.maxOutputTokens === null ? "" : String(p.maxOutputTokens), key: "",
  };
}

/** Another preset on a new profile: its provider and address. The model and the key belong to the old one. */
export function withPreset(d: AiProfileDraft, presetId: string): AiProfileDraft {
  const next = newDraft(presetId);
  return { ...next, name: d.name, temperature: d.temperature, maxOutputTokens: d.maxOutputTokens };
}

/** null for blank; NaN for what is not a number, which the shared check then refuses. */
const numberOf = (s: string): number | null => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));

function rawPatch(d: AiProfileDraft) {
  return {
    name: d.name, preset: d.preset, baseUrl: d.baseUrl, model: d.model,
    temperature: numberOf(d.temperature), maxOutputTokens: numberOf(d.maxOutputTokens),
  };
}

export interface AiDraftProblems { name?: string; model?: string; address?: string; temperature?: string; maxOutputTokens?: string }

/** Field errors for the form; null when it can be saved. */
export function draftProblems(d: AiProfileDraft): AiDraftProblems | null {
  const raw = rawPatch(d);
  const check = (key: keyof typeof raw): string | undefined =>
    aiProfilePatchProblem({ [key]: raw[key] }, false, d.provider) ?? undefined;
  const all: AiDraftProblems = {
    name: check("name"), model: check("model"), address: check("baseUrl"),
    temperature: check("temperature"), maxOutputTokens: check("maxOutputTokens"),
  };
  return Object.values(all).some((v) => v !== undefined) ? all : null;
}

/**
 * With `original` null (a new profile): every field. With an original: only the fields that differ after healing;
 * null when nothing changed. `provider` is sent on create only. Never call while draftProblems is not null.
 */
export function draftPatch(original: AiProfileView | null, d: AiProfileDraft): AiProfilePatch | null {
  const next = healAiProfilePatch(rawPatch(d));
  if (original === null) return { ...next, provider: d.provider };
  const patch: AiProfilePatch = {};
  for (const k of ["name", "baseUrl", "model", "temperature", "maxOutputTokens"] as const) {
    if (next[k] !== undefined && next[k] !== original[k]) Object.assign(patch, { [k]: next[k] });
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * True when saving will make main drop the stored key: the profile has one and the draft's address has another
 * origin. An address that is not usable yet does not count.
 */
export function keyNeedsReentry(original: AiProfileView | null, d: AiProfileDraft): boolean {
  if (original === null || !original.hasKey) return false;
  const url = healAiProfilePatch({ baseUrl: d.baseUrl }).baseUrl;
  return url !== undefined && aiOriginChanged(original.baseUrl, url);
}

/** What to send to `ai:profile-set-key` after saving: a key, null to remove the stored one, undefined for neither. */
export function keyChange(original: AiProfileView | null, d: AiProfileDraft, removeKey: boolean): string | null | undefined {
  const typed = d.key.trim();
  // A dropped key is already gone in main, so only a newly typed one is sent.
  if (keyNeedsReentry(original, d)) return typed === "" ? undefined : typed;
  if (removeKey && original?.hasKey) return null;
  return typed === "" ? undefined : typed;
}
