// The service dialog's form state and the patch it sends. Normalising matches healServicePatch, so a field counts
// as changed only when the stored value would really differ.
import { isoDate, line, text } from "../../../shared/collections/heal";
import { healLink } from "../../../shared/projects/record";
import {
  isLiveProvider, isTokenShape, PROVIDER_METERS, SERVICE_LIMITS, SERVICE_MESSAGES,
  type AccountKind, type Meter, type MeterPeriod, type ServicePatch, type ServiceProvider, type ServiceView,
} from "../../../shared/usage/services";

/** One meter's fields as typed; used and limit are text ("" = none). */
export interface MeterDraft { key: string; label: string; unit: string; period: MeterPeriod; used: string; limit: string; source: "live" | "manual" }

export interface ServiceDraft {
  provider: ServiceProvider; name: string; account: string; accountKind: AccountKind; plan: string;
  url: string; renewal: string; notes: string; meters: MeterDraft[]; token: string;
}

const amount = (n: number | null): string => (n === null ? "" : String(n));

const meterDraft = (m: Meter): MeterDraft => ({
  key: m.key, label: m.label, unit: m.unit, period: m.period, used: amount(m.used), limit: amount(m.limit), source: m.source,
});

/** The meters a provider starts with: its presets, or none for a custom service. */
export function providerMeters(provider: ServiceProvider): MeterDraft[] {
  return provider === "custom" ? [] : PROVIDER_METERS[provider].map(meterDraft);
}

export function newDraft(provider: ServiceProvider = "github"): ServiceDraft {
  return {
    provider, name: "", account: "", accountKind: "user", plan: "", url: "", renewal: "", notes: "",
    meters: providerMeters(provider), token: "",
  };
}

export function draftOf(s: ServiceView): ServiceDraft {
  return {
    provider: s.provider, name: s.name, account: s.account, accountKind: s.accountKind, plan: s.plan,
    url: s.url ?? "", renewal: s.renewal ?? "", notes: s.notes, meters: s.meters.map(meterDraft), token: "",
  };
}

/** Switching provider on a new service: fresh presets, the typed name kept. */
export const withProvider = (d: ServiceDraft, provider: ServiceProvider): ServiceDraft =>
  ({ ...d, provider, meters: providerMeters(provider), accountKind: "user", account: provider === "custom" ? "" : d.account });

/** A non-negative number from text, or null when empty or not a number. */
export function parseAmount(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** A meter key from its label: [a-z0-9-], at most 32, not in `taken`; "meter", "meter-2", ... when the label gives none. */
export function meterKey(label: string, taken: readonly string[]): string {
  const base = label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, SERVICE_LIMITS.meterKey - 3) || "meter";
  if (!taken.includes(base)) return base;
  for (let i = 2; ; i++) { const k = `${base}-${i}`; if (!taken.includes(k)) return k; }
}

/** A blank custom meter with a key that is free. */
export const blankMeter = (taken: readonly string[]): MeterDraft =>
  ({ key: meterKey("", taken), label: "", unit: "", period: "month", used: "", limit: "", source: "manual" });

export interface DraftProblems { name?: string; account?: string; url?: string; renewal?: string; meters?: string }

/** Field errors for the form; null when it can be saved. */
export function draftProblem(d: ServiceDraft): DraftProblems | null {
  const out: DraftProblems = {};
  if (line(d.name, SERVICE_LIMITS.name) === "") out.name = SERVICE_MESSAGES.name;
  if (isLiveProvider(d.provider) && line(d.account, SERVICE_LIMITS.account) === "") out.account = SERVICE_MESSAGES.account;
  if (d.url.trim() !== "" && healLink(d.url.trim()) === null) out.url = SERVICE_MESSAGES.url;
  if (d.renewal.trim() !== "" && isoDate(d.renewal.trim()) === null) out.renewal = SERVICE_MESSAGES.renewal;
  if (d.provider === "custom" && d.meters.some((m) => line(m.label, SERVICE_LIMITS.meterLabel) === "")) out.meters = "Give every meter a label.";
  for (const m of d.meters) {
    if ((m.used.trim() !== "" && parseAmount(m.used) === null) || (m.limit.trim() !== "" && parseAmount(m.limit) === null)) {
      out.meters = "Enter amounts as plain numbers, or leave them empty.";
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function meterOf(m: MeterDraft): Meter {
  const limit = parseAmount(m.limit);
  return {
    key: m.key, label: line(m.label, SERVICE_LIMITS.meterLabel), unit: line(m.unit, SERVICE_LIMITS.meterUnit), period: m.period,
    used: m.source === "live" ? null : parseAmount(m.used), limit: limit === 0 ? null : limit,
    source: m.source, fetchedAt: null,
  };
}

/** The comparable part of a meter: main keeps a live meter's used and fetchedAt, so those never count as an edit. */
const meterShape = (m: Meter): string => JSON.stringify([m.key, m.label, m.unit, m.period, m.source === "live" ? null : m.used, m.limit, m.source]);

/** Custom meters added in the form get a key from their label, free among the others; kept and preset meters keep theirs. */
function keyedMeters(original: ServiceView | null, d: ServiceDraft): MeterDraft[] {
  const known = original?.meters.map((m) => m.key) ?? [];
  const keep = (m: MeterDraft) => d.provider !== "custom" || known.includes(m.key);
  const taken = d.meters.filter(keep).map((m) => m.key);
  return d.meters.map((m) => {
    if (keep(m)) return m;
    const key = meterKey(m.label, taken);
    taken.push(key);
    return { ...m, key };
  });
}

/**
 * With `original` null (a new service): every field. With an original: only the fields that differ after
 * normalising; null when nothing changed. `provider` is sent on create only. Never call while draftProblem is not null.
 */
export function draftPatch(original: ServiceView | null, d: ServiceDraft): ServicePatch | null {
  const next = {
    name: line(d.name, SERVICE_LIMITS.name),
    account: d.provider === "custom" ? "" : line(d.account, SERVICE_LIMITS.account),
    accountKind: d.provider === "github" ? d.accountKind : ("user" as AccountKind),
    plan: line(d.plan, SERVICE_LIMITS.plan),
    url: d.url.trim() === "" ? null : healLink(d.url.trim()),
    renewal: d.renewal.trim() === "" ? null : isoDate(d.renewal.trim()),
    notes: text(d.notes, SERVICE_LIMITS.notes),
    meters: keyedMeters(original, d).slice(0, SERVICE_LIMITS.meters).map(meterOf),
  };
  if (original === null) return { provider: d.provider, ...next };
  const patch: ServicePatch = {};
  if (next.name !== original.name) patch.name = next.name;
  if (next.account !== original.account) patch.account = next.account;
  if (next.accountKind !== original.accountKind) patch.accountKind = next.accountKind;
  if (next.plan !== original.plan) patch.plan = next.plan;
  if (next.url !== original.url) patch.url = next.url;
  if (next.renewal !== original.renewal) patch.renewal = next.renewal;
  if (next.notes !== original.notes) patch.notes = next.notes;
  if (next.meters.map(meterShape).join("|") !== original.meters.map(meterShape).join("|")) patch.meters = next.meters;
  return Object.keys(patch).length > 0 ? patch : null;
}

/** Why the typed token cannot be saved, or undefined (empty counts as not typed). */
export const tokenProblem = (token: string): string | undefined =>
  token.trim() === "" || isTokenShape(token.trim()) ? undefined : SERVICE_MESSAGES.token;

/** Quick choices for a live meter's limit, such as a plan's allowance. Empty for a meter without a known plan table. */
export function limitPresets(provider: ServiceProvider, key: string): { label: string; limit: number }[] {
  if (provider === "github" && key === "actions-minutes") return [{ label: "Free", limit: 2000 }, { label: "Pro", limit: 3000 }];
  return [];
}
