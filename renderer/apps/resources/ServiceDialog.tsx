import { useState } from "react";
import {
  ACCOUNT_KINDS, PROVIDER_LABELS, SERVICE_LIMITS, SERVICE_PROVIDERS, isLiveProvider,
  type AccountKind, type ServicePatch, type ServiceView,
} from "../../../shared/usage/services";
import { FormDialog } from "../../components/common/FormDialog";
import { Segmented } from "../../components/common/Segmented";
import { TextArea } from "../../components/common/TextArea";
import { TextField } from "../../components/common/TextField";
import { TokenField } from "../../components/common/TokenField";
import { errorMessage } from "../../utils/errorMessage";
import { MetersFields } from "./MetersFields";
import { draftOf, draftPatch, draftProblem, newDraft, tokenProblem, withProvider, type ServiceDraft } from "./serviceDraft";

/** What the dialog hands over: the changed fields, and the token (a string sets it, null removes it, undefined leaves it). */
export interface ServiceChange { patch: ServicePatch; token: string | null | undefined }

interface Props {
  /** The service being edited; null for a new one. */
  service: ServiceView | null;
  /** Resolves when saved; a rejection's message is shown in the form and the dialog stays open. */
  onSave(change: ServiceChange): Promise<void>;
  onRemove(): void;
  onClose(): void;
  inline?: boolean;
}

const PROVIDER_OPTIONS = SERVICE_PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABELS[p] }));
const KIND_OPTIONS: { value: AccountKind; label: string }[] = ACCOUNT_KINDS.map((k) => ({ value: k, label: k === "user" ? "User" : "Organization" }));
const TOKEN_HELP = {
  github: "A fine-grained token with Plan: read for a user, or organization billing read. It is stored encrypted and never shown again.",
  cloudflare: "A token with Account Analytics: Read. It is stored encrypted and never shown again.",
  custom: "",
} as const;

export function ServiceDialog({ service, onSave, onRemove, onClose, inline }: Props) {
  const [draft, setDraft] = useState<ServiceDraft>(() => (service ? draftOf(service) : newDraft()));
  const [removeToken, setRemoveToken] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const set = <K extends keyof ServiceDraft>(key: K, value: ServiceDraft[K]) => { setFailure(null); setDraft((d) => ({ ...d, [key]: value })); };
  const live = isLiveProvider(draft.provider);
  const problem = draftProblem(draft);
  const tokenError = tokenProblem(draft.token);
  // Show a field's error once something is typed (an empty required field only disables Save).
  const shown = {
    url: problem?.url, renewal: problem?.renewal,
    account: draft.account.trim() !== "" ? problem?.account : undefined,
  };
  const token: string | null | undefined = !live ? undefined : removeToken ? null : draft.token.trim() !== "" ? draft.token.trim() : undefined;
  const patch = (): ServiceChange | null => {
    const p = draftPatch(service, draft);
    return p === null && token === undefined ? null : { patch: p ?? {}, token };
  };
  const save = async (change: ServiceChange): Promise<boolean> => {
    try { await onSave(change); return true; } catch (e) { setFailure(errorMessage(e)); return false; }
  };

  return (
    <FormDialog title={service ? "Edit service" : "Add a service"} size="lg" saveLabel={service ? "Save changes" : "Add service"}
      invalid={problem !== null || tokenError !== undefined} patch={patch} onSave={save} onRemove={service ? onRemove : undefined}
      onClose={onClose} inline={inline} formClassName="form-grid">
      {!service && (
        <div className="form-wide resources-provider">
          <span className="label">Provider</span>
          <Segmented label="Provider" options={PROVIDER_OPTIONS} value={draft.provider} onChange={(p) => { setFailure(null); setRemoveToken(false); setDraft((d) => withProvider(d, p)); }} />
          <p className="hint">{live ? "Usage is fetched from the provider with a token." : "A custom service has meters you fill in by hand."}</p>
        </div>
      )}
      <TextField label="Name" data-autofocus value={draft.name} onChange={(v) => set("name", v)} placeholder={live ? PROVIDER_LABELS[draft.provider] : "Supabase"}
        maxLength={SERVICE_LIMITS.name} />
      <TextField label="Plan" value={draft.plan} onChange={(v) => set("plan", v)} placeholder="Free" maxLength={SERVICE_LIMITS.plan} />
      {live && (
        <TextField label={draft.provider === "github" ? "Login or organization" : "Account id"} value={draft.account}
          onChange={(v) => set("account", v)} error={shown.account} spellCheck={false} maxLength={SERVICE_LIMITS.account} />
      )}
      {draft.provider === "github" && (
        <div className="resources-kind">
          <span className="label">Account type</span>
          <Segmented label="Account type" options={KIND_OPTIONS} value={draft.accountKind} onChange={(k) => set("accountKind", k)} />
        </div>
      )}
      <TextField label="Dashboard link" value={draft.url} onChange={(v) => set("url", v)} error={shown.url} placeholder="https://" spellCheck={false} inputMode="url" />
      <TextField label="Renews on" type="date" value={draft.renewal} onChange={(v) => set("renewal", v)} error={shown.renewal} />
      <MetersFields provider={draft.provider} meters={draft.meters} onChange={(m) => set("meters", m)} error={problem?.meters} />
      {live && (
        <TokenField hasToken={service?.hasToken ?? false} value={draft.token} onChange={(v) => set("token", v)}
          removed={removeToken} onRemovedChange={setRemoveToken} error={tokenError} help={TOKEN_HELP[draft.provider]}
          maxLength={SERVICE_LIMITS.token} />
      )}
      <TextArea label="Notes" value={draft.notes} onChange={(v) => set("notes", v)} maxLength={SERVICE_LIMITS.notes} rows={3} />
      <p className="hint form-wide">Notes are plain text and stored unencrypted. Do not keep passwords or secrets here.</p>
      {failure && <p className="resources-form-error form-wide" role="alert">{failure}</p>}
    </FormDialog>
  );
}
