// Small state kept in localStorage: every read is healed, and storage that is off or full just means the state
// is not remembered. Used by the Projects view and the dashboard sidebar.

/** JSON.parse of localStorage[key] through `heal`; a missing key heals null; any exception (storage off, bad JSON) heals null. */
export function loadStored<T>(key: string, heal: (raw: unknown) => T): T {
  try {
    const raw = localStorage.getItem(key);
    return heal(raw ? JSON.parse(raw) : null);
  } catch {
    return heal(null);
  }
}

/** JSON.stringify into localStorage[key]; a failure (storage off or full) is ignored. */
export function saveStored(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage off or full: the state is not remembered */ }
}

/** load, change, save: for a screen that sets another screen's stored state before navigating there. */
export function updateStored<T>(key: string, heal: (raw: unknown) => T, change: (value: T) => T): void {
  saveStored(key, change(loadStored(key, heal)));
}
