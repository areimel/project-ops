import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "../../utils/cx";
import { isHeld, stripDuration, stripMode, toggleLabel } from "./newsStripModel";
import { Icon, type IconName } from "./Icon";
import { IconButton } from "./IconButton";
import type { StatusTone } from "./StatusDot";

export interface NewsStripItem { id: string; label: string; text: string; meta?: string; tone?: StatusTone }

interface Props {
  items: readonly NewsStripItem[];
  /** The fixed block at the left: "News", or "Incident" with `alert`. */
  lead: { text: string; tone?: StatusTone; alert?: boolean };
  /** An item was activated. */
  onOpen(id: string): void;
  /** The lead block was activated (the shell opens the News section). */
  onLead?(): void;
  /** A mark before the lead text (the strip knows no kinds; the caller picks it). */
  leadIcon?: IconName;
  ariaLabel?: string;
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof matchMedia === "function" && matchMedia(REDUCED_QUERY).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(REDUCED_QUERY);
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

function ItemList({ items, onOpen, hidden, listRef }: {
  items: readonly NewsStripItem[]; onOpen(id: string): void; hidden?: boolean; listRef?: React.Ref<HTMLUListElement>;
}) {
  return (
    <ul className="news-strip-list" ref={listRef} aria-hidden={hidden || undefined}>
      {items.map((it) => (
        <li key={it.id} className="news-strip-li">
          <button type="button" className={cx("news-strip-item", `tone-${it.tone ?? "muted"}`)}
            tabIndex={hidden ? -1 : undefined} onClick={() => onOpen(it.id)}>
            <span className="news-strip-label">{it.label}</span>
            <span className="news-strip-text">{it.text}</span>
            {it.meta ? <span className="news-strip-meta">{it.meta}</span> : null}
          </button>
          <span className="news-strip-sep" aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}

/** A one-line chyron: a fixed lead block, the pause button, then the items sliding right to left at a constant speed. Generic: no news sources, no IPC. */
export function NewsStrip({ items, lead, onOpen, onLead, leadIcon, ariaLabel = "News" }: Props) {
  const reduced = useReducedMotion();
  const viewportRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [sizes, setSizes] = useState({ track: 0, viewport: 0 });
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const has = items.length > 0;

  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const list = listRef.current;
    if (!vp || !list) return;
    const measure = () => setSizes((s) => {
      const next = { track: list.offsetWidth, viewport: vp.clientWidth };
      return s.track === next.track && s.viewport === next.viewport ? s : next;
    });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    ro.observe(list);
    return () => ro.disconnect();
  }, [has, items, reduced]);

  if (!has) return null;

  const mode = stripMode(reduced, sizes.track, sizes.viewport);
  const held = isHeld({ userPaused, hover, focus });
  const leadMark = leadIcon ? <span className="news-strip-lead-icon"><Icon name={leadIcon} size={14} /></span> : null;
  const style = { "--news-strip-shift": `${sizes.track}px`, "--news-strip-time": `${stripDuration(sizes.track)}s` } as CSSProperties;

  return (
    <section className={cx("news-strip", `news-strip-${mode}`, lead.alert && "news-strip-alert", held && "is-held")} aria-label={ariaLabel}>
      {onLead ? (
        <button type="button" className={cx("news-strip-lead", `tone-${lead.tone ?? "accent"}`)} onClick={onLead}>{leadMark}{lead.text}</button>
      ) : (
        <span className={cx("news-strip-lead", `tone-${lead.tone ?? "accent"}`)}>{leadMark}{lead.text}</span>
      )}
      {mode === "reduced" ? null : (
        <IconButton icon={userPaused ? "play" : "pause"} label={toggleLabel(userPaused)} className="news-strip-toggle"
          aria-pressed={userPaused} onClick={() => setUserPaused((p) => !p)} />
      )}
      <div className="news-strip-viewport" ref={viewportRef}
        onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setFocus(false);
          // Focus scrolled the clipped viewport to show an item; give that offset back so the loop is seamless.
          if (mode === "scroll") e.currentTarget.scrollLeft = 0;
        }}>
        <div className="news-strip-track" style={style}>
          <ItemList items={items} onOpen={onOpen} listRef={listRef} />
          {mode === "scroll" ? <ItemList items={items} onOpen={onOpen} hidden /> : null}
        </div>
      </div>
    </section>
  );
}
