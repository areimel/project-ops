import { useEffect, useState } from "react";
import type { WindowState } from "../../shared/windowActions";
import { useAppEvent } from "./useAppEvent";

const DEFAULT_STATE: WindowState = { maximized: false, fullscreen: false, focused: true };

/** The window's maximized, fullscreen and focus state: read once, then pushed by main. */
export function useWindowState(): WindowState {
  const [state, setState] = useState<WindowState>(DEFAULT_STATE);
  useEffect(() => {
    let alive = true;
    window.app.invoke("window:state").then((s) => { if (alive) setState(s); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  useAppEvent("window:state-changed", setState);
  return state;
}
