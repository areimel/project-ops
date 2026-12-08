import type { ProjectView } from "../../../shared/projects/view";
import { BarStrip } from "../../components/common/BarStrip";
import { KeyValue, KeyValueList } from "../../components/common/KeyValue";
import { activityLabel, commitWeeks } from "./cardModel";
import { siteRows } from "./dossier/dossierModel";

type Source = Pick<ProjectView, "site" | "links" | "commitDays">;

/** True when the large card's right column has something to show. */
export function hasCardDetails(p: Source, openTasks?: number): boolean {
  return siteRows(p).length > 0 || p.commitDays.length > 0 || (openTasks ?? 0) > 0;
}

interface Props {
  project: Source;
  now: number;
  openTasks?: number;
  /** Opens the project page, where the tasks are listed. */
  onShow(): void;
}

/** The large card's right column: site details, twelve weeks of commits and the open task count. */
export function ProjectCardDetails({ project: p, now, openTasks, onShow }: Props) {
  if (!hasCardDetails(p, openTasks)) return null;
  const rows = siteRows(p);
  const tasks = openTasks ?? 0;
  const weeks = commitWeeks(p.commitDays, now);
  return (
    <div className="projects-card-details">
      {(rows.length > 0 || tasks > 0) && (
        <KeyValueList className="projects-card-site">
          {rows.map((r) => <KeyValue key={r.key} label={r.label}>{r.value}</KeyValue>)}
          {tasks > 0 && (
            <KeyValue label="Open tasks">
              <button type="button" className="projects-link" title="Open project page" onClick={onShow}
                aria-label={`${tasks} open ${tasks === 1 ? "task" : "tasks"}: open project page`}>{tasks}</button>
            </KeyValue>
          )}
        </KeyValueList>
      )}
      {p.commitDays.length > 0 && (
        <div className="projects-card-activity">
          <span className="label projects-card-activity-label">Activity</span>
          <BarStrip values={weeks} height={32} highlightLast ariaLabel={activityLabel(weeks)} />
        </div>
      )}
    </div>
  );
}
