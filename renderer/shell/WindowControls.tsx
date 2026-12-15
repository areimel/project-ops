import type { WindowAction, WindowState } from "../../shared/windowActions";
import { Icon } from "../components/common/Icon";
import { IS_MAC } from "../utils/platform";
import { fire } from "./ipcSafe";

const run = (action: WindowAction) => fire(() => window.app.invoke("window:action", action), "Running a window action");

/** Minimize, maximize or restore, and close, flush right in the title bar. Not on macOS (native lights) or in fullscreen. */
export function WindowControls({ state }: { state: WindowState }) {
  if (IS_MAC || state.fullscreen) return null;
  const maxLabel = state.maximized ? "Restore" : "Maximize";
  return (
    <div className="titlebar-window">
      <button type="button" className="titlebar-window-btn" aria-label="Minimize" title="Minimize" onClick={() => run("minimize")}>
        <Icon name="minus" />
      </button>
      <button type="button" className="titlebar-window-btn" aria-label={maxLabel} title={maxLabel} onClick={() => run("toggle-maximize")}>
        <Icon name={state.maximized ? "flip-to-front" : "square"} />
      </button>
      <button type="button" className="titlebar-window-btn titlebar-window-close" aria-label="Close" title="Close" onClick={() => run("close")}>
        <Icon name="close" />
      </button>
    </div>
  );
}
