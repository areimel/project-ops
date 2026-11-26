import type { NotePatch } from "../../shared/notes/notes";
import { clearDone, create, listViews, remove, update } from "../features/notes";
import { handle, type Check } from "./handle";
import { v } from "./validate";

// The patch is the one raw argument and goes straight into healNotePatch (features/notes.ts).
// Everything else addresses a note by record id.
const patch = v.raw as Check<NotePatch>;

export function register(): void {
  handle("notes:list", v.none, () => listViews());
  handle("notes:create", v.args(patch), (raw) => create(raw));
  handle("notes:update", v.args(v.recordId, patch), (id, raw) => update(id, raw));
  handle("notes:remove", v.args(v.recordId), (id) => remove(id));
  handle("notes:clear-done", v.none, () => clearDone());
}
