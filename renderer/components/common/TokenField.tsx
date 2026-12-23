import { useState } from "react";
import { Button } from "./Button";
import { TextField } from "./TextField";

interface Props {
  /** What the secret is called in the field's words. Default "token". */
  noun?: "token" | "key";
  /** A secret is already stored (its value is never sent back). */
  hasToken: boolean;
  value: string;
  onChange(v: string): void;
  /** The saved secret will be removed when the form is saved. */
  removed: boolean;
  onRemovedChange(v: boolean): void;
  error?: string;
  help: string;
  maxLength?: number;
}

/** Write-only secret entry: "Token saved" with Replace and Remove, or a password field. The saved value is never shown. */
export function TokenField({ noun = "token", hasToken, value, onChange, removed, onRemovedChange, error, help, maxLength }: Props) {
  const [replacing, setReplacing] = useState(false);
  const title = noun === "key" ? "Key" : "Token";
  if (hasToken && removed) {
    return (
      <div className="form-wide token-field">
        <span className="hint">The {noun} is removed when you save.</span>
        <Button variant="link" onClick={() => onRemovedChange(false)}>Keep it</Button>
      </div>
    );
  }
  if (hasToken && !replacing) {
    return (
      <div className="form-wide token-field">
        <span className="token-field-saved">{title} saved</span>
        <span className="btn-row">
          <Button variant="quiet" onClick={() => setReplacing(true)}>Replace</Button>
          <Button variant="quiet" icon="trash" onClick={() => onRemovedChange(true)}>Remove</Button>
        </span>
      </div>
    );
  }
  return (
    <div className="form-wide token-field-entry">
      <TextField label={hasToken ? `New ${noun}` : `API ${noun}`} type="password" autoComplete="off" spellCheck={false}
        value={value} onChange={onChange} error={error} maxLength={maxLength} placeholder={`Paste a ${noun}`} />
      <p className="hint">{help}</p>
      {hasToken && <Button variant="link" onClick={() => { onChange(""); setReplacing(false); }}>Keep the saved {noun}</Button>}
    </div>
  );
}
