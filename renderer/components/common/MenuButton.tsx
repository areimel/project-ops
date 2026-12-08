import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { useDismiss } from "../../hooks/useDismiss";
import { Icon, type IconName } from "./Icon";
import { Kbd } from "./Kbd";
import { firstEnabled, flatten, lastEnabled, nextEnabled } from "./menuButtonModel";

export interface MenuItemSpec {
  id: string;
  label: string;
  /** An Electron accelerator or a key, shown as a key cap on the right. */
  shortcut?: string;
  disabled?: boolean;
  onSelect(): void;
}

export interface MenuGroup { label: string; items: MenuItemSpec[] }

interface Props {
  icon: IconName;
  /** The trigger's accessible name; also the menu's. */
  label: string;
  /** Tooltip. Default: the label. */
  title?: string;
  groups: MenuGroup[];
  /** Which edge of the trigger the panel lines up with. Default "end". */
  align?: "start" | "end";
  /** Start open without taking focus (the styleguide). */
  defaultOpen?: boolean;
  className?: string;
  panelClassName?: string;
}

/**
 * An icon button that opens a menu of grouped commands. It remembers what had focus before it was opened and
 * gives focus back to it before running an item, so a Paste lands in the field the owner was typing in.
 */
export function MenuButton({ icon, label, title, groups, align = "end", defaultOpen, className = "", panelClassName = "" }: Props) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const before = useRef<HTMLElement | null>(null);
  const userOpened = useRef(false);
  const flat = useMemo(() => flatten(groups), [groups]);
  const navItems = flat.map((f) => f.item);

  // The element that had focus before the trigger took it. Only noted while closed.
  const remember = (el: Element | null) => {
    if (open || !(el instanceof HTMLElement) || root.current?.contains(el)) return;
    before.current = el;
  };

  const close = (refocus: boolean) => { setOpen(false); setActive(-1); if (refocus) btn.current?.focus(); };
  useDismiss(root, (reason) => close(reason === "escape" && userOpened.current), { enabled: open });

  const openAt = (index: number) => { userOpened.current = true; setOpen(true); setActive(index); };

  useEffect(() => {
    if (open && active >= 0) itemRefs.current[active]?.focus();
  }, [open, active]);

  const run = (spec: MenuItemSpec) => {
    if (spec.disabled) return;
    close(false);
    const target = before.current?.isConnected ? before.current : btn.current;
    target?.focus();
    spec.onSelect();
  };

  const onTriggerKey = (e: KeyboardEvent) => {
    remember(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (open) setActive(nextEnabled(navItems, active, e.key === "ArrowDown" ? 1 : -1));
      else openAt(e.key === "ArrowDown" ? firstEnabled(navItems) : lastEnabled(navItems));
    } else if ((e.key === "Enter" || e.key === " ") && !open) {
      e.preventDefault();
      openAt(firstEnabled(navItems));
    }
  };

  const onMenuKey = (e: KeyboardEvent) => {
    let next: number | null = null;
    if (e.key === "ArrowDown") next = nextEnabled(navItems, active, 1);
    else if (e.key === "ArrowUp") next = nextEnabled(navItems, active, -1);
    else if (e.key === "Home") next = firstEnabled(navItems);
    else if (e.key === "End") next = lastEnabled(navItems);
    else if (e.key === "Tab") { btn.current?.focus(); close(false); return; }
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };

  return (
    <div className={`menu-btn ${className}`.trim()} ref={root}>
      <button type="button" ref={btn} className={`icon-btn ${open ? "is-active" : ""}`.trim()} title={open ? undefined : title ?? label}
        aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={id}
        onPointerDown={() => remember(document.activeElement)}
        onFocus={(e: FocusEvent) => remember(e.relatedTarget as Element | null)}
        onKeyDown={onTriggerKey}
        onClick={() => (open ? close(false) : openAt(firstEnabled(navItems)))}>
        <Icon name={icon} />
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} onKeyDown={onMenuKey}
          className={`menu-panel ${align === "start" ? "is-start" : ""} ${panelClassName}`.trim()}>
          {groups.map((g, gi) => (
            <div key={`${gi}-${g.label}`} role="group" aria-labelledby={`${id}-g${gi}`} className="menu-group">
              <div id={`${id}-g${gi}`} className="menu-group-label label">{g.label}</div>
              {flat.filter((f) => f.group === gi).map(({ item, index }) => (
                
                  <button key={item.id} type="button" role="menuitem" ref={(el) => { itemRefs.current[index] = el; }} tabIndex={-1}
                    aria-disabled={item.disabled ? "true" : undefined}
                    className={`menu-item ${index === active ? "is-active" : ""} ${item.disabled ? "is-disabled" : ""}`.trim()}
                    onPointerMove={() => { if (!item.disabled && index !== active) setActive(index); }}
                    onClick={() => run(item)}>
                    <span className="menu-item-label">{item.label}</span>
                    {item.shortcut && <span className="menu-item-keys"><Kbd k={item.shortcut} /></span>}
                  </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
