/** How many toasts show at once. */
export const MAX_TOASTS = 4;

/**
 * Adds a toast at the end. When the list is full the oldest toast without an action goes first, because an
 * action toast (Undo) has no timer and must not vanish before it is used; an action toast is dropped only
 * when every toast has one.
 */
export function pushToast<T extends { action?: unknown }>(list: readonly T[], item: T, max: number = MAX_TOASTS): T[] {
  const next = [...list];
  while (next.length >= max && next.length > 0) {
    const plain = next.findIndex((t) => !t.action);
    next.splice(plain === -1 ? 0 : plain, 1);
  }
  next.push(item);
  return next;
}
