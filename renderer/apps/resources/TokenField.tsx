import { useState } from "react";
import { Button } from "../../components/common/Button";
import { TextField } from "../../components/common/TextField";
import { SERVICE_LIMITS } from "../../../shared/usage/services";

interface Props {
  /** The service already has a token stored (its value is never sent back). */
  hasToken: boolean;
  value: string;
  onChange(v: string): void;
  /** The saved token will be removed when the form is saved. */
  removed: boolean;
  onRemovedChange(v: boolean): void;
  error?: string;
  help: string;
}

/** Write-only token entry: "Token saved" with Replace and Remove, or a password field. The saved value is never shown. */
export function TokenField({ hasToken, value, onChange, removed, onRemovedChange, error, help }: Props) {
  const [replacing, setReplacing] = useState(false);
  if (hasToken && removed) {
    return (
      <div className="form-wide resources-token">
        <span className="hint">The token is removed when you save.</span>
        <Button variant="link" onClick={() => onRemovedChange(false)}>Keep it</Button>
      </div>
    );
  }
  if (hasToken && !replacing) {
    return (
      <div className="form-wide resources-token">
        <span className="resources-token-saved">Token saved</span>
        <span className="btn-row">
          <Button variant="quiet" onClick={() => setReplacing(true)}>Replace</Button>
          <Button variant="quiet" icon="trash" onClick={() => onRemovedChange(true)}>Remove</Button>
        </span>
      </div>
    );
  }
  return (
    <div className="form-wide resources-token-field">
      <TextField label={hasToken ? "New token" : "API token"} type="password" autoComplete="off" spellCheck={false}
        value={value} onChange={onChange} error={error} maxLength={SERVICE_LIMITS.token} placeholder="Paste a token" />
      <p className="hint">{help}</p>
      {hasToken && <Button variant="link" onClick={() => { onChange(""); setReplacing(false); }}>Keep the saved token</Button>}
    </div>
  );
}
