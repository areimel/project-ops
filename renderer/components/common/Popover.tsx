import { useId, useRef, useState, type ReactNode } from "react";
import { useDismiss } from "../../hooks/useDismiss";
import { Icon, type IconName } from "./Icon";

interface Props {
  icon: IconName;
  /** The trigger's accessible name; also the panel's. */
  label: string;
  /** Tooltip. Default: the label. */
  title?: string;
  /** Which edge of the trigger the panel lines up with. Default "end". */
  align?: "start" | "end";
  children: ReactNode;
  /** Start open without taking focus (the styleguide). */
  defaultOpen?: boolean;
  className?: string;
  panelClassName?: string;
}

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** An icon button that opens a non-modal panel of controls under it. */
export function Popover({ icon, label, title, align = "end", children, defaultOpen, className = "", panelClassName = "" }: Props) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const close = (refocus: boolean) => { setOpen(false); if (refocus) btn.current?.focus(); };
  // A pre-opened panel (never opened by the owner) closes without pulling focus.
  const userOpened = useRef(false);
  useDismiss(root, (reason) => close(reason === "escape" && userOpened.current), { enabled: open });

  const toggle = () => {
    if (open) { close(false); return; }
    userOpened.current = true;
    setOpen(true);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus());
  };

  return (
    <div className={`popover ${className}`.trim()} ref={root}>
      <button type="button" ref={btn} className={`icon-btn ${open ? "is-active" : ""}`.trim()} title={title ?? label} aria-label={label}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={toggle}>
        <Icon name={icon} />
      </button>
      {open && (
        <div id={id} ref={panel} role="dialog" aria-label={label}
          className={`popover-panel ${align === "start" ? "is-start" : ""} ${panelClassName}`.trim()}>
          {children}
        </div>
      )}
    </div>
  );
}
