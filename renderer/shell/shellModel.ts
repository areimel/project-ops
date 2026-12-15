import type { ModeSetting } from "../../shared/settings";

/** system -> light -> dark -> system. */
export function nextMode(mode: ModeSetting): ModeSetting {
  return mode === "system" ? "light" : mode === "light" ? "dark" : "system";
}
