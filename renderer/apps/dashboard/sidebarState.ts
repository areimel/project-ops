// The dashboard sidebar's open or folded state, kept in localStorage. Every read is healed; storage that is off
// or full just means the choice is not remembered. The pure parts are tested in tests/apps/sidebarState.test.ts.

export const SIDEBAR_KEY = "dashboard.sidebar.v1";
/** Under this window width the sidebar starts folded, until the owner picks. */
export const SIDEBAR_FOLD_BELOW = 1000;

/** Null until the owner has used the toggle. */
export interface SidebarState { collapsed: boolean | null }

export function healSidebarState(raw: unknown): SidebarState {
  if (raw && typeof raw === "object" && typeof (raw as { collapsed?: unknown }).collapsed === "boolean") {
    return { collapsed: (raw as { collapsed: boolean }).collapsed };
  }
  return { collapsed: null };
}

/** The stored choice wins; with none, a narrow window starts folded. */
export function isCollapsed(state: SidebarState, windowWidth: number): boolean {
  return state.collapsed ?? windowWidth < SIDEBAR_FOLD_BELOW;
}

export function loadSidebarState(): SidebarState {
  try {
    const raw = localStorage.getItem(SIDEBAR_KEY);
    return healSidebarState(raw ? JSON.parse(raw) : null);
  } catch {
    return healSidebarState(null);
  }
}

export function saveSidebarState(state: SidebarState): void {
  try { localStorage.setItem(SIDEBAR_KEY, JSON.stringify(state)); } catch { /* storage off: the choice is not remembered */ }
}
