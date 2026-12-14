/** Pure rules for the NewsStrip: how fast it moves, whether it moves, and when it holds still. */

/** Constant scroll speed in pixels per second, whatever the content length. */
export const STRIP_SPEED = 48;

/** The shortest loop in seconds, so a barely wide track does not whirl. */
export const STRIP_MIN_SECONDS = 8;

/** Seconds for the track to travel one copy's width at a constant speed. */
export function stripDuration(trackWidthPx: number, pxPerSecond: number = STRIP_SPEED): number {
  const speed = Number.isFinite(pxPerSecond) && pxPerSecond > 0 ? pxPerSecond : STRIP_SPEED;
  const width = Number.isFinite(trackWidthPx) && trackWidthPx > 0 ? trackWidthPx : 0;
  return Math.max(STRIP_MIN_SECONDS, width / speed);
}

/** True when the content is wider than its viewport. Unmeasured (zero) sizes never scroll. */
export function shouldScroll(trackWidthPx: number, viewportWidthPx: number): boolean {
  return viewportWidthPx > 0 && trackWidthPx > viewportWidthPx;
}

export type StripMode = "scroll" | "static" | "reduced";

/**
 * "reduced": the user prefers no motion, so a plain scrollable row with one copy.
 * "scroll": the content overflows, so it loops (two copies).
 * "static": it fits, so it stays put (one copy).
 */
export function stripMode(reducedMotion: boolean, trackWidthPx: number, viewportWidthPx: number): StripMode {
  if (reducedMotion) return "reduced";
  return shouldScroll(trackWidthPx, viewportWidthPx) ? "scroll" : "static";
}

/** The track holds still while the user paused it, the pointer is over it or focus is inside it. */
export function isHeld(state: { userPaused: boolean; hover: boolean; focus: boolean }): boolean {
  return state.userPaused || state.hover || state.focus;
}

/** The pause button's label names the action it will do. */
export function toggleLabel(userPaused: boolean): string {
  return userPaused ? "Play news" : "Pause news";
}
