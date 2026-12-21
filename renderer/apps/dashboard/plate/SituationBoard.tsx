import { HazardBand, RegMarks } from "../../../components/common/Graphics";
import { Mosaic } from "../../../components/common/Mosaic";
import type { CommitCalendar, LatestEvent, StatusCounts } from "../intelModel";
import { ActivityPanel } from "./ActivityPanel";
import { PlateFooter } from "./PlateFooter";
import { PlateHeader } from "./PlateHeader";
import { PlateReadouts } from "./PlateReadouts";
import { PlateStatusLine } from "./PlateStatusLine";
import { TaskFeed } from "./TaskFeed";
import "./plate.css";

interface Props {
  counts: StatusCounts;
  /** How many scan folders are set. */
  roots: number;
  lastScan: number | null;
  now: number;
  scanning: boolean;
  onRescan(): void;
  /** Null while the Tasks feature is off. */
  tasks: { open: number; overdue: number } | null;
  /** The one-line summary from statusLine(). */
  line: { clear: boolean; text: string };
  calendar: CommitCalendar;
  events: LatestEvent[];
  onShow(id: string): void;
}

/** The hero of the dashboard: the portfolio at a glance, with activity and tasks, in one framed plate. */
export function SituationBoard({ counts, roots, lastScan, now, scanning, onRescan, tasks, line, calendar, events, onShow }: Props) {
  return (
    <section className="dashboard-plate" aria-label="Situation board">
      <RegMarks />
      <HazardBand>Situation board</HazardBand>
      <div className="dashboard-plate-body">
        <PlateHeader counts={counts} now={now} />
        <PlateStatusLine line={line} />
        <PlateReadouts counts={counts} tasks={tasks} />
        <Mosaic className="dashboard-plate-mosaic" aria-label="Activity and tasks">
          <ActivityPanel span={tasks ? 7 : 12} calendar={calendar} events={events} now={now} onShow={onShow} />
          {tasks && <TaskFeed span={5} />}
        </Mosaic>
        <PlateFooter roots={roots} lastScan={lastScan} now={now} scanning={scanning} onRescan={onRescan} />
      </div>
    </section>
  );
}
