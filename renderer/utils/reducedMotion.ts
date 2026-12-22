// The one reduced-motion test, for code that moves things itself (CSS handles its own in base.css).
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia(REDUCED_MOTION_QUERY).matches;
