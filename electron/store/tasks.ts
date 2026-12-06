// The main-only tasks collection; the page reaches it only through the tasks:* handlers.
import { taskSpec, type TaskFields } from "../../shared/tasks/tasks";
import { openCollection, type Collection } from "./collection";

export const tasksStore = (): Collection<TaskFields> => openCollection(taskSpec);
