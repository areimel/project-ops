import { Ledger, LedgerRow } from "../../../components/common/Ledger";
import { MosaicCell } from "../../../components/common/Mosaic";
import { plural } from "../../../utils/plural";
import { relativeTime } from "../../projects/projectsModel";
import { CommitCalendar } from "./CommitCalendar";
import type { CommitCalendar as Calendar, LatestEvent } from "../intelModel";
import { PanelHint } from "../PanelParts";
import "../panels.css";

interface Props {
  calendar: Calendar;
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

export function ActivityPanel({ calendar, events, now, onShow, span, narrowSpan }: Props) {
  return (
    <MosaicCell label="Activity" span={span} narrowSpan={narrowSpan}>
      <p className="dashboard-activity-caption">
        {calendar.total === 0
          ? "Commits per day across all projects. None in the last year yet."
          : `${plural(calendar.total, "commit", "commits")} across all projects in the last year`}
      </p>
      <CommitCalendar calendar={calendar} />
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
