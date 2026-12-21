import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useLatest } from "../hooks/useLatest";
import { fire } from "./ipcSafe";
import { getApps, useApps } from "./registry/appRegistry";
import { leavesScreen, homeRoute, routeFor, routerReducer, type Route, type RouterAction } from "./router";
import type { ConfirmOptions } from "./ShellContext";

const appIds = (): string[] => getApps().map((a) => a.id);
// The registry changes (a feature switch, a plugin screen), so the ids are read at each call.
const reducer = (route: Route, action: RouterAction): Route => routerReducer(route, action, appIds());

/**
 * Route state plus the navigation guard. `navigate` asks `confirm` first when a screen has set a guard message
 * and the move would leave that screen; the router itself stays pure.
 */
export function useShellNav(confirm: (o: ConfirmOptions) => Promise<boolean>) {
  const [stored, dispatch] = useReducer(reducer, undefined, () => homeRoute(appIds()));
  const ids = useApps().map((a) => a.id);
  const route = routeFor(stored, ids);
  // The screen is already gone (a feature switched off while it showed), so there is nothing to leave: no prompt.
  useEffect(() => { if (route !== stored) dispatch({ type: "home" }); }, [route, stored]);
  const routeRef = useLatest(route);
  const guard = useRef<string | null>(null);

  /** Resolves true once the move is made, false when the owner chose to stay. */
  const navigate = useCallback((action: RouterAction): Promise<boolean> => {
    const message = guard.current;
    if (!message || !leavesScreen(routeRef.current, reducer(routeRef.current, action))) { dispatch(action); return Promise.resolve(true); }
    return confirm({ title: "Leave this screen?", body: message, confirmLabel: "Leave", cancelLabel: "Stay here", danger: true })
      .then((ok) => { if (ok) dispatch(action); return ok; });
  }, [confirm, routeRef]);

  const setGuard = useCallback((message: string | null) => {
    guard.current = message;
    fire(() => window.app.invoke("window:set-guard", message), "Setting the close guard");
  }, []);

  const hasGuard = useCallback(() => guard.current, []);
  return useMemo(() => ({ route, navigate, setGuard, guardMessage: hasGuard }), [route, navigate, setGuard, hasGuard]);
}
