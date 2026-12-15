/**
 * True when an edit dialog points at a record that is no longer in a list that has finished loading, so the
 * editor should forget the id (otherwise a restore with the same id would reopen the dialog by itself).
 * While the list is still loading nothing is cleared: a deep link opens a dialog before the list arrives.
 */
export function editTargetGone(status: "loading" | "ready" | "error", editingId: string | null, ids: readonly string[]): boolean {
  return status === "ready" && editingId !== null && !ids.includes(editingId);
}
