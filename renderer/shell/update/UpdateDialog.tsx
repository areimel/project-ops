import type { CSSProperties } from "react";
import { Button } from "../../components/common/Button";
import { Dialog } from "../../components/common/Dialog";
import { HazardBand } from "../../components/common/Graphics";
import { Readout, ReadoutRow } from "../../components/common/Readout";
import type { UpdateAction, UpdateDialogModel } from "./updateModel";
import "./update.css";

type FillStyle = CSSProperties & { "--fill": number };

interface Props {
  model: UpdateDialogModel;
  /** A footer button, or "copy" (the fallback's commands to the clipboard, through main). */
  onAction(action: UpdateAction | "copy"): void;
  onClose(): void;
  /** Shown in place (the styleguide); see `Dialog`. */
  inline?: boolean;
}

/** The update dialog: a file plate (hazard band, version readouts), where things stand, the release notes and the way by hand. */
export function UpdateDialog({ model: m, onAction, onClose, inline }: Props) {
  const footerHasRelease = m.buttons.some((b) => b.action === "open-release");
  const footer = m.buttons.length > 0 ? (
    <>
      {m.buttons.map((b) => (
        <Button key={b.action} variant={b.variant} className={b.start ? "dialog-foot-start" : undefined}
          onClick={() => (b.action === "later" ? onClose() : onAction(b.action))}>{b.label}</Button>
      ))}
    </>
  ) : undefined;
  return (
    <Dialog title={m.title} onClose={onClose} footer={footer} inline={inline}>
      <div className="shell-update">
        {m.band && <HazardBand className="shell-update-band">{m.band}</HazardBand>}
        <ReadoutRow className="shell-update-facts" ariaLabel="Versions">
          {m.facts.map((f) => <Readout key={f.label} label={f.label} value={f.value} tone={f.label === "Release" ? "accent" : undefined} />)}
        </ReadoutRow>
        <p className="shell-update-status" aria-live="polite">{m.status}</p>
        {m.progress !== undefined && <Progress percent={m.progress} />}
        {m.error && <p className="shell-update-error" role="alert">{m.error}</p>}
        {m.fallback && (
          <section className="shell-update-fallback" aria-label="Install by hand">
            <p className="shell-update-note">{m.fallback.note}</p>
            {m.fallback.commands && (
              <pre className="shell-update-commands"><code>{m.fallback.commands.join("\n")}</code></pre>
            )}
            <div className="btn-row">
              {m.fallback.commands && <Button variant="quiet" icon="copy" onClick={() => onAction("copy")}>Copy commands</Button>}
              {!footerHasRelease && <Button variant="link" icon="external-link" onClick={() => onAction("open-release")}>Open release page</Button>}
            </div>
          </section>
        )}
        {m.notes && (
          <section className="shell-update-notes-block" aria-label="Release notes">
            <h3 className="label shell-update-kicker">Release notes</h3>
            <div className="shell-update-notes" tabIndex={0}>{m.notes}</div>
          </section>
        )}
      </div>
    </Dialog>
  );
}

/** The download: a ticked bar like the usage meters, and the percent in mono. */
function Progress({ percent }: { percent: number | null }) {
  const p = percent === null ? null : Math.max(0, Math.min(100, Math.round(percent)));
  const style: FillStyle = { "--fill": (p ?? 0) / 100 };
  return (
    <div className="shell-update-progress">
      <div className="shell-update-bar" style={style} role="progressbar" aria-label="Download"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={p ?? undefined} aria-valuetext={p === null ? "Starting" : `${p} percent`}>
        <span className="shell-update-fill" />
      </div>
      <span className="shell-update-percent">{p === null ? "–" : `${p} %`}</span>
    </div>
  );
}
