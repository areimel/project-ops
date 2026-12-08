// Window and edit actions the page can ask main to run (title-bar buttons, the in-page menu).
// Pure: no electron, no React.

export const WINDOW_ACTIONS = [
  "minimize", "toggle-maximize", "close", "quit",
  "undo", "redo", "cut", "copy", "paste", "select-all",
  "reload", "force-reload", "toggle-devtools",
] as const;
export type WindowAction = (typeof WINDOW_ACTIONS)[number];

/** Actions only a dev build runs (and shows). */
export const DEV_ACTIONS: readonly WindowAction[] = ["reload", "force-reload", "toggle-devtools"];
export const isDevAction = (a: WindowAction): boolean => DEV_ACTIONS.includes(a);

/** Whether main may run `action`: dev actions are refused in a packaged build. */
export const actionAllowed = (a: WindowAction, packaged: boolean): boolean => !(packaged && isDevAction(a));

export const ACTION_LABEL: Record<WindowAction, string> = {
  "minimize": "Minimize",
  "toggle-maximize": "Maximize",
  "close": "Close window",
  "quit": "Quit",
  "undo": "Undo",
  "redo": "Redo",
  "cut": "Cut",
  "copy": "Copy",
  "paste": "Paste",
  "select-all": "Select all",
  "reload": "Reload",
  "force-reload": "Force reload",
  "toggle-devtools": "Toggle developer tools",
};

/** Display accelerators, as Electron's role defaults bind them on Linux and Windows (command-table spelling). */
export const ACTION_ACCELERATOR: Partial<Record<WindowAction, string>> = {
  "minimize": "CmdOrCtrl+M",
  "close": "CmdOrCtrl+W",
  "quit": "CmdOrCtrl+Q",
  "undo": "CmdOrCtrl+Z",
  "redo": "CmdOrCtrl+Y",
  "cut": "CmdOrCtrl+X",
  "copy": "CmdOrCtrl+C",
  "paste": "CmdOrCtrl+V",
  "select-all": "CmdOrCtrl+A",
  "reload": "CmdOrCtrl+R",
  "force-reload": "CmdOrCtrl+Shift+R",
  "toggle-devtools": "CmdOrCtrl+Shift+I",
};

export interface WindowState { maximized: boolean; fullscreen: boolean; focused: boolean }
