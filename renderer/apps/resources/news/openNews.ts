// The one way other screens (the dashboard's preview and attention row, the shell's strip) open the News section:
// go to the Resources screen and ask the section to scroll into view. The request is kept until the section takes
// it, so it also works when the Resources screen is not mounted yet.
import type { RouterAction } from "../../../shell/router";
import { RESOURCES_APP_ID } from "../resourcesModel";

/** The News section's element id on the Resources page. */
export const NEWS_SECTION_ID = "resources-news";

let pending = false;
const listeners = new Set<() => void>();

/** Open the Resources screen and reveal its News section. */
export function openNewsSection(navigate: (action: RouterAction) => void): void {
  pending = true;
  navigate({ type: "open", appId: RESOURCES_APP_ID });
  for (const l of listeners) l();
}

/** True once per request: the section calls it on mount and whenever `onNewsReveal` fires, then scrolls itself into view. */
export function takeNewsReveal(): boolean {
  const was = pending;
  pending = false;
  return was;
}

/** Tells a mounted section that a reveal was asked for. Returns the unsubscribe. */
export function onNewsReveal(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
