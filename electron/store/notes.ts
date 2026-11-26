// The main-only dashboard notes collection; the page reaches it only through the notes:* handlers.
import { noteSpec, type NoteFields } from "../../shared/notes/notes";
import { openCollection, type Collection } from "./collection";

export const notesStore = (): Collection<NoteFields> => openCollection(noteSpec);
