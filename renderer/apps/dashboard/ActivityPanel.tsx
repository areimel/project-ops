import { BarStrip } from "../../components/common/BarStrip";
import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import { plural } from "../../utils/plural";
import { formatDate } from "../projects/dossier/dossierModel";
import { relativeTime } from "../projects/projectsModel";
import type { CommitWeek, LatestEvent } from "./intelModel";
import { PanelHint } from "./PanelParts";
import "./panels.css";

interface Props {
  weeks: CommitWeek[];
  events: LatestEvent[];
  now: number;
  onShow(id: string): void;
  span?: number;
  narrowSpan?: 6 | 12;
}

const KIND = {
  commit: { code: "COM", verb: "Committed" },
  opened: { code: "OPN", verb: "Opened" },
  edited: { code: "EDT", verb: "Edited" },
} as const;

export function ActivityPanel({ weeks, events, now, onShow, span, narrowSpan }: Props) {
  const total = weeks.reduce((n, w) => n + w.count, 0);
  const values = weeks.map((w) => ({ key: String(w.start), value: w.count, title: `Week of ${formatDate(w.start)}: ${plural(w.count, "project", "projects")}` }));
  return (
    <MosaicCell label="Activity" span={span} narrowSpan={narrowSpan}>
      <p className="dashboard-activity-caption">Last commit by week, {weeks.length} weeks</p>
      <BarStrip values={values} highlightLast ariaLabel={`Last commits over ${weeks.length} weeks: ${plural(total, "project", "projects")}`} />
      {weeks.length > 0 && (
        <div className="dashboard-activity-axis" aria-hidden="true">
          <span>{formatDate(weeks[0].start)}</span>
          <span>This week</span>
        </div>
      )}
      {events.length === 0 ? (
        <PanelHint>No activity yet. Commits, opens and edits show up here.</PanelHint>
      ) : (
        <Ledger ariaLabel="Latest activity">
          {events.map((e) => (
            <LedgerRow
              key={`${e.kind}-${e.projectId}`}
              lead={<span className="dashboard-code" title={KIND[e.kind].verb}>{KIND[e.kind].code}</span>}
              title={e.name}
              onTitle={() => onShow(e.projectId)}
              meta={`${KIND[e.kind].verb} ${relativeTime(e.at, now)}`}
            />
          ))}
        </Ledger>
      )}
    </MosaicCell>
  );
}
