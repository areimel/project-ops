// Screen-reader text for the board's drag and drop, as plain strings (dnd-kit's `accessibility.announcements`
// takes these). Structural types only: no dnd-kit import.
import { STATUS_LABELS, type TaskStatus } from "../../../shared/tasks/tasks";

export interface TaskSpot { title: string; status: TaskStatus; position: number; size: number }   // position 1-based
type Lookup = (id: string) => TaskSpot | null;          // a task id (or a column id: null) in the current order
interface Ev { active: { id: string | number }; over: { id: string | number } | null }

const where = (s: TaskSpot): string => `position ${s.position} of ${s.size}`;

/** Unknown ids give "" (nothing announced). Over nothing: "<title> is no longer over a column." */
export function boardAnnouncements(lookup: Lookup): {
  onDragStart(e: Pick<Ev, "active">): string;
  onDragOver(e: Ev): string;
  onDragEnd(e: Ev): string;
  onDragCancel(e: Pick<Ev, "active">): string;
} {
  const spot = (e: Pick<Ev, "active">): TaskSpot | null => lookup(String(e.active.id));
  return {
    onDragStart(e) {
      const s = spot(e);
      return s ? `Picked up ${s.title}. Position ${s.position} of ${s.size} in ${STATUS_LABELS[s.status]}.` : "";
    },
    onDragOver(e) {
      const s = spot(e);
      if (!s) return "";
      return e.over ? `${s.title} moved to ${STATUS_LABELS[s.status]}, ${where(s)}.` : `${s.title} is no longer over a column.`;
    },
    onDragEnd(e) {
      const s = spot(e);
      if (!s) return "";
      return e.over ? `${s.title} dropped in ${STATUS_LABELS[s.status]}, ${where(s)}.` : `${s.title} was dropped outside a column and did not move.`;
    },
    onDragCancel(e) {
      const s = spot(e);
      return s ? `Moving ${s.title} was cancelled. It is back in ${STATUS_LABELS[s.status]}.` : "";
    },
  };
}

/** The keyboard instructions read when a grip gets focus. */
export const BOARD_INSTRUCTIONS =
  "Press space to pick up a task. Use the arrow keys to move it, space to drop it, escape to cancel.";
