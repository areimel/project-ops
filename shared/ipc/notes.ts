import type { NotePatch, NoteView } from "../notes/notes";
import { event, invoke } from "./define";

// The owner's dashboard notes and to-dos. Text arrives only inside a patch, which main heals before storing.
export const notesIpc = {
  "notes:list": invoke<[], NoteView[]>(),
  "notes:create": invoke<[patch: NotePatch], NoteView>(),                    // needs text
  "notes:update": invoke<[id: string, patch: NotePatch], NoteView>(),
  "notes:remove": invoke<[id: string], void>(),
  "notes:clear-done": invoke<[], number>(),                                  // removes every done to-do; how many
  "notes:changed": event<NoteView[]>(),                                      // after every write
} as const;
