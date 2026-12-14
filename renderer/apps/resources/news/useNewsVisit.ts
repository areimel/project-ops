import { useEffect, useRef, type RefObject } from "react";
import { shouldMarkSeen } from "./newsSectionModel";
import { onNewsReveal, takeNewsReveal } from "./openNews";

const DWELL_MS = 1500;

/** The cell around an element inside it (the News section's own cell). */
const cellOf = (el: HTMLElement | null): HTMLElement | null => el?.closest<HTMLElement>(".mosaic-cell") ?? null;

/**
 * Two things the section does on a visit. Reveal: when another screen asked for the section (`takeNewsReveal`), scroll it into
 * view and move focus to its first control. Seen: once the section has been at least half visible for 1.5 s, call
 * `markSeen` (once per visit, and only while something is new).
 */
export function useNewsVisit(anchor: RefObject<HTMLElement | null>, newItems: number, markSeen: () => void): void {
  const latest = useRef({ newItems, markSeen });
  latest.current = { newItems, markSeen };
  const marked = useRef(false);

  useEffect(() => {
    const reveal = () => {
      if (!takeNewsReveal()) return;
      const cell = cellOf(anchor.current);
      if (!cell) return;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cell.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
      cell.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    };
    reveal();
    return onNewsReveal(reveal);
  }, [anchor]);

  useEffect(() => {
    const cell = cellOf(anchor.current);
    if (!cell || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => { if (timer !== null) { clearTimeout(timer); timer = null; } };
    const io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      // A section taller than the window can never be half inside it; half the window counts then.
      const seen = e.intersectionRatio >= 0.5 || (e.rootBounds !== null && e.intersectionRect.height >= e.rootBounds.height * 0.5);
      if (!seen) { stop(); return; }
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        if (!shouldMarkSeen(latest.current.newItems, marked.current)) return;
        marked.current = true;
        latest.current.markSeen();
      }, DWELL_MS);
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    io.observe(cell);
    return () => { stop(); io.disconnect(); };
  }, [anchor]);
}
