import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { IconButton } from "../../components/common/IconButton";
import { TaskCard, type TaskCardProps } from "./TaskCard";

/** A task card the board can reorder: pointer drags from anywhere on the card, the keyboard from the grip. */
export function SortableTaskCard(props: Omit<TaskCardProps, "handle" | "dragging" | "overlay" | "compact">) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id });
  return (
    <div ref={setNodeRef} className="tasks-sortable" style={{ transform: CSS.Translate.toString(transform), transition }} {...listeners}>
      <TaskCard {...props} dragging={isDragging}
        handle={<IconButton ref={setActivatorNodeRef} icon="drag-and-drop" label={`Move ${props.task.title}`} {...attributes} />} />
    </div>
  );
}
