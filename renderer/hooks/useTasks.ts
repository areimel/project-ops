import { useSyncExternalStore } from "react";
import { placeTask } from "../../shared/tasks/order";
import type { TaskPatch, TaskStatus, TaskView } from "../../shared/tasks/tasks";
import { createPushStore } from "./pushStore";

const store = createPushStore<TaskView[]>({
  load: () => window.app.invoke("tasks:list"),
  subscribe: (onPush) => window.app.on("tasks:changed", onPush),
  initial: [],
});

const api = {
  reload: () => store.reload(),
  create: (patch: TaskPatch): Promise<TaskView> => window.app.invoke("tasks:create", patch),
  update: (id: string, patch: TaskPatch): Promise<TaskView> => window.app.invoke("tasks:update", id, patch),
  remove: (id: string): Promise<void> => window.app.invoke("tasks:remove", id),
  restore: (id: string): Promise<TaskView> => window.app.invoke("tasks:restore", id),
  clearDone: (): Promise<number> => window.app.invoke("tasks:clear-done"),
  /** Optimistic move: the local guess shows at once; the following tasks:changed push replaces it. On failure
   *  the list is reloaded from main and the error is rethrown. */
  async place(id: string, status: TaskStatus, beforeId: string | null): Promise<void> {
    store.set(placeTask(store.getSnapshot().value, id, status, beforeId));
    try {
      await window.app.invoke("tasks:move", id, status, beforeId);
    } catch (e) {
      void store.reload();
      throw e;
    }
  },
};

/** The owner's tasks; the list changes only when main pushes `tasks:changed` (or on an optimistic move). */
export function useTasks(): {
  tasks: TaskView[]; status: "loading" | "ready" | "error"; error: string | null;
} & typeof api {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { tasks: snap.value, status: snap.status, error: snap.error, ...api };
}
