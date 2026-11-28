import { useSyncExternalStore } from "react";
import type { NotePatch, NoteView } from "../../shared/notes/notes";
import { createPushStore } from "./pushStore";

const store = createPushStore<NoteView[]>({
  load: () => window.app.invoke("notes:list"),
  subscribe: (onPush) => window.app.on("notes:changed", onPush),
  initial: [],
});

const api = {
  reload: () => store.reload(),
  create: (patch: NotePatch): Promise<NoteView> => window.app.invoke("notes:create", patch),
  update: (id: string, patch: NotePatch): Promise<NoteView> => window.app.invoke("notes:update", id, patch),
  remove: (id: string): Promise<void> => window.app.invoke("notes:remove", id),
  clearDone: (): Promise<number> => window.app.invoke("notes:clear-done"),
};

/** The owner's dashboard notes and to-dos; the list changes only when main pushes `notes:changed`. */
export function useNotes(): {
  notes: NoteView[]; status: "loading" | "ready" | "error"; error: string | null;
} & typeof api {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { notes: snap.value, status: snap.status, error: snap.error, ...api };
}
