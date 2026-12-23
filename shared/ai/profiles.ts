// An AI connection profile: one provider, one model, one optional API key. The owner keeps several and gives each
// job (a role, shared/ai/roles.ts) one of them. Main-only collection; the page edits one through a healed patch.
// The key is not a field: it is stored encrypted beside the record (ai_profile_keys) and a view says `hasKey` only.
import type { CollectionSpec, RecordBase } from "../collections/base";
import { isObject, line, oneOf } from "../collections/heal";
import { AI_ADDRESS_MESSAGES, aiAddressProblem, healAiAddress } from "./address";

export const AI_PROVIDERS = ["openai-compatible", "anthropic", "openai", "google"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_LIMITS = { max: 20, name: 60, model: 120, maxTemperature: 2, maxOutputTokens: 200000, key: 512 } as const;

export interface AiPreset {
  id: string;
  name: string;
  provider: AiProvider;
  baseUrl: string;       // "" = the provider's own address; an openai-compatible preset's is a starting point the owner may edit
  modelHint: string;     // an example model id for the form's placeholder
  needsKey: boolean;     // false = the server usually runs without one
  note: string;          // one line for the form
}

/** The fixed catalogue the profile form offers. `custom` is any OpenAI-compatible server. */
export const AI_PRESETS: readonly AiPreset[] = [
  { id: "unsloth", name: "Unsloth Studio", provider: "openai-compatible", baseUrl: "http://localhost:8000/v1", modelHint: "unsloth/Qwen3-4B-GGUF", needsKey: true, note: "Create a key in Unsloth Studio under Settings > API. Replace localhost with the machine's name if it runs elsewhere." },
  { id: "ollama", name: "Ollama", provider: "openai-compatible", baseUrl: "http://localhost:11434/v1", modelHint: "qwen3:8b", needsKey: false, note: "Ollama's OpenAI-compatible endpoint. No key is needed." },
  { id: "lmstudio", name: "LM Studio", provider: "openai-compatible", baseUrl: "http://localhost:1234/v1", modelHint: "qwen/qwen3-8b", needsKey: false, note: "Start the local server in LM Studio first." },
  { id: "openrouter", name: "OpenRouter", provider: "openai-compatible", baseUrl: "https://openrouter.ai/api/v1", modelHint: "deepseek/deepseek-chat", needsKey: true, note: "One key for many hosted models." },
  { id: "deepseek", name: "DeepSeek", provider: "openai-compatible", baseUrl: "https://api.deepseek.com/v1", modelHint: "deepseek-chat", needsKey: true, note: "DeepSeek's own API." },
  { id: "anthropic", name: "Anthropic", provider: "anthropic", baseUrl: "", modelHint: "claude-sonnet-5-6", needsKey: true, note: "Claude models through the Anthropic API." },
  { id: "openai", name: "OpenAI", provider: "openai", baseUrl: "", modelHint: "gpt-4o-mini", needsKey: true, note: "OpenAI's API." },
  { id: "google", name: "Google", provider: "google", baseUrl: "", modelHint: "gemini-2.5-flash", needsKey: true, note: "Gemini models through the Google AI API." },
  { id: "custom", name: "Other (OpenAI-compatible)", provider: "openai-compatible", baseUrl: "", modelHint: "model-name", needsKey: false, note: "Any server that speaks the OpenAI chat completions API (llama.cpp, vLLM and others)." },
];
const PRESET_IDS = AI_PRESETS.map((p) => p.id);
export const aiPreset = (id: string): AiPreset | null => AI_PRESETS.find((p) => p.id === id) ?? null;

export interface AiProfileFields {
  name: string;                    // never empty
  provider: AiProvider;            // fixed after create
  preset: string;                  // an AI_PRESETS id, or "" (kept for the form's hints only)
  baseUrl: string;                 // healAiAddress; "" = the provider's own address (never "" for openai-compatible)
  model: string;                   // never empty; the provider's model id
  temperature: number | null;      // 0..2; null = the provider's default
  maxOutputTokens: number | null;  // 1..200000; null = the provider's default
}

export interface AiProfileView extends AiProfileFields { id: string; hasKey: boolean }
export type AiProfilePatch = Partial<AiProfileFields>;

const temperature = (x: unknown): number | null | undefined =>
  x === null ? null : typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= AI_LIMITS.maxTemperature ? Math.round(x * 100) / 100 : undefined;
const outputTokens = (x: unknown): number | null | undefined =>
  x === null ? null : typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= AI_LIMITS.maxOutputTokens ? x : undefined;

/** "" for a blank address, the healed address, or null when it is not usable. */
function address(x: unknown): string | null {
  if (typeof x === "string" && x.trim() === "") return "";
  return healAiAddress(x);
}

/** A stored record's fields; null when the name, the model or the address is unusable. */
export function healAiProfile(raw: unknown): AiProfileFields | null {
  if (!isObject(raw)) return null;
  const name = line(raw.name, AI_LIMITS.name);
  const model = line(raw.model, AI_LIMITS.model);
  if (name === "" || model === "" || !AI_PROVIDERS.includes(raw.provider as AiProvider)) return null;
  const provider = raw.provider as AiProvider;
  const baseUrl = address(raw.baseUrl ?? "");
  if (baseUrl === null || (provider === "openai-compatible" && baseUrl === "")) return null;
  return {
    name, provider, model, baseUrl,
    preset: oneOf(raw.preset, PRESET_IDS, ""),
    temperature: temperature(raw.temperature) ?? null,
    maxOutputTokens: outputTokens(raw.maxOutputTokens) ?? null,
  };
}

/** Keeps the user keys with valid values; an invalid value drops that key. `provider` is honoured only by create. */
export function healAiProfilePatch(raw: unknown): AiProfilePatch {
  const out: AiProfilePatch = {};
  if (!isObject(raw)) return out;
  const name = line(raw.name, AI_LIMITS.name);
  if (name !== "") out.name = name;
  const model = line(raw.model, AI_LIMITS.model);
  if (model !== "") out.model = model;
  if (AI_PROVIDERS.includes(raw.provider as AiProvider)) out.provider = raw.provider as AiProvider;
  if (typeof raw.preset === "string") out.preset = oneOf(raw.preset, PRESET_IDS, "");
  if (Object.hasOwn(raw, "baseUrl")) { const a = address(raw.baseUrl); if (a !== null) out.baseUrl = a; }
  const t = temperature(raw.temperature);
  if (t !== undefined) out.temperature = t;
  const m = outputTokens(raw.maxOutputTokens);
  if (m !== undefined) out.maxOutputTokens = m;
  return out;
}

export const AI_PROFILE_MESSAGES = {
  name: "Enter a name.",
  model: "Enter the model's id.",
  provider: "Pick a provider.",
  address: AI_ADDRESS_MESSAGES.empty,
  temperature: `Temperature is a number from 0 to ${AI_LIMITS.maxTemperature}.`,
  maxOutputTokens: "The output limit is a whole number of tokens.",
  full: `You can keep at most ${AI_LIMITS.max} profiles.`,
  key: "That does not look like an API key.",
  keyring: "This computer has no secure place to keep a key, so it was not saved.",
  gone: "That profile no longer exists.",
} as const;

/**
 * Why a raw patch cannot be saved, in the owner's words, or null. A key that was sent but did not survive healing
 * is an error; with `requireAll` (a new profile) a missing name, model or provider is one too. `provider` is the
 * profile's provider (the patch's for a new one), which decides whether a blank address is allowed.
 */
export function aiProfilePatchProblem(raw: unknown, requireAll: boolean, provider?: AiProvider): string | null {
  const sent = isObject(raw) ? raw : {};
  const patch = healAiProfilePatch(raw);
  const has = (k: string): boolean => Object.hasOwn(sent, k);
  if (patch.name === undefined && (requireAll || has("name"))) return AI_PROFILE_MESSAGES.name;
  if (requireAll && patch.provider === undefined) return AI_PROFILE_MESSAGES.provider;
  if (patch.model === undefined && (requireAll || has("model"))) return AI_PROFILE_MESSAGES.model;
  const kind = provider ?? patch.provider;
  if (has("baseUrl") && patch.baseUrl === undefined) return aiAddressProblem(sent.baseUrl) ?? AI_ADDRESS_MESSAGES.invalid;
  if (kind === "openai-compatible" && (patch.baseUrl === "" || (requireAll && patch.baseUrl === undefined))) return AI_PROFILE_MESSAGES.address;
  if (has("temperature") && patch.temperature === undefined) return AI_PROFILE_MESSAGES.temperature;
  if (has("maxOutputTokens") && patch.maxOutputTokens === undefined) return AI_PROFILE_MESSAGES.maxOutputTokens;
  return null;
}

/** Only main opens it (openCollection(aiProfileSpec)). */
export const aiProfileSpec: CollectionSpec<AiProfileFields> = {
  name: "ai-profiles", version: 1, max: AI_LIMITS.max, heal: healAiProfile,
};

export function toAiProfileView(record: RecordBase & AiProfileFields, hasKey: boolean): AiProfileView {
  const { name, provider, preset, baseUrl, model, temperature: t, maxOutputTokens: m } = record;
  return { id: record.id, name, provider, preset, baseUrl, model, temperature: t, maxOutputTokens: m, hasKey };
}
