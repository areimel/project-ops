import { stateTone, type FooterState } from "./footerModel";

/** The short version, or the app's save state in its place. */
export function FooterVersion({ state }: { state: FooterState }) {
  // Not a live region while saving: autosave would announce "Saving" and "Saved" on every pause in typing.
  // A failure is the one state worth interrupting for; the key remounts the element so the alert is read.
  return (
    <span key={state.tone === "error" ? "error" : "state"}
      className={`shell-footer-cell shell-footer-state label tone-${stateTone(state.tone)} is-${state.tone}`}
      role={state.tone === "error" ? "alert" : undefined}>{state.label}</span>
  );
}
