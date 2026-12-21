import { useEffect, useRef } from "react";
import type { DeepLink } from "../../shared/ipc/app";
import { useAppEvent } from "../hooks/useAppEvent";
import { useLatest } from "../hooks/useLatest";
import { useSettingsLoaded } from "../hooks/useSettings";
import { useActivationFinished, useApps } from "./registry/appRegistry";
import { fire } from "./ipcSafe";
import { holdsLink, type RouterAction } from "./router";
import type { ConfirmOptions } from "./ShellContext";

interface Options {
  navigate(action: RouterAction): void;
  confirm(o: ConfirmOptions): Promise<boolean>;
  guardMessage(): string | null;
}

/** Messages from main that are not menu commands: deep links and the close request. */
export function useShellEvents({ navigate, confirm, guardMessage }: Options): void {
  const nav = useLatest(navigate);
  const ask = useLatest(confirm);
  const guard = useLatest(guardMessage);

  // A link that arrives before the feature switches and the plugin screens are known waits (a newer one replaces it).
  const ids = useApps().map((a) => a.id);
  const settingsLoaded = useSettingsLoaded();
  const activationFinished = useActivationFinished();
  const held = useRef<DeepLink | null>(null);
  const idsKey = ids.join("\n");
  const state = useLatest({ ids, ready: { settings: settingsLoaded, plugins: activationFinished } });

  useAppEvent("app:deep-link", (link) => {
    const { ids: now, ready } = state.current;
    if (holdsLink(link, now, ready)) { held.current = link; return; }
    held.current = null;
    nav.current({ type: "deep-link", link });
  });

  useEffect(() => {
    const link = held.current;
    if (!link || holdsLink(link, ids, { settings: settingsLoaded, plugins: activationFinished })) return;
    held.current = null;
    nav.current({ type: "deep-link", link });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids' key stands for the array
  }, [idsKey, settingsLoaded, activationFinished]);

  // Subscribe first (above), then tell main it may flush a link that arrived during start-up.
  useEffect(() => { fire(() => window.app.invoke("app:ready"), "Announcing the window"); }, []);

  useAppEvent("window:close-requested", () => {
    const message = guard.current();
    if (!message) { fire(() => window.app.invoke("window:confirm-close"), "Closing the window"); return; }
    void ask.current({ title: "Close with unsaved changes?", body: message, confirmLabel: "Close anyway", cancelLabel: "Keep open", danger: true })
      .then((ok) => { if (ok) fire(() => window.app.invoke("window:confirm-close"), "Closing the window"); });
  });
}
