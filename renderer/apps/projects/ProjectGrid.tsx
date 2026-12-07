// The card grid the Projects screen and the dashboard share: one card size per grid.
import type { ProjectView } from "../../../shared/projects/view";
import type { CardSize } from "./cardModel";
import { ProjectCard, type CardActions } from "./ProjectCard";

interface Props {
  projects: readonly ProjectView[];
  size: CardSize;
  label: string;
  now: number;
  actions: CardActions;
  selected?: string | null;
  /** Open tasks per project id; large cards show the count. */
  openTasks?: ReadonlyMap<string, number>;
}

export function ProjectGrid({ projects, size, label, now, actions, selected = null, openTasks }: Props) {
  return (
    <ul className={`card-grid projects-grid projects-grid-${size}`} aria-label={label}>
      {projects.map((p) => (
        <ProjectCard key={p.id} project={p} size={size} selected={p.id === selected} now={now} actions={actions}
          openTasks={openTasks?.get(p.id)} />
      ))}
    </ul>
  );
}
