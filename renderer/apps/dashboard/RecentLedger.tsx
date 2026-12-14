import type { ProjectView } from "../../../shared/projects/view";
import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import { StatusDot } from "../../components/common/StatusDot";
import { cardStatus } from "../projects/cardModel";
import type { CardActions } from "../projects/ProjectCard";
import { OpenActions } from "../projects/ProjectParts";
import { relativeTime } from "../projects/projectsModel";
import { recentTiles } from "./dashboardModel";
import type { PanelSpan } from "./PanelParts";

interface Props extends PanelSpan {
  projects: readonly ProjectView[];
  now: number;
  actions: CardActions;
}

/** The projects opened most recently from the app, one line each. */
export function RecentLedger({ projects, now, actions, span, narrowSpan }: Props) {
  const rows = recentTiles(projects);
  return (
    <MosaicCell label="Recent" end={rows.length > 0 ? String(rows.length) : undefined} span={span} narrowSpan={narrowSpan}>
      {rows.length === 0 ? (
        <p className="hint dashboard-hint">Projects you open in an editor, a terminal or the file manager are listed here, newest first.</p>
      ) : (
        <Ledger ariaLabel="Recently opened projects">
          {rows.map((p) => {
            const s = cardStatus(p);
            const meta = [p.branch, `opened ${relativeTime(p.lastOpenedAt, now)}`].filter(Boolean).join(" · ");
            return (
              <LedgerRow key={p.id} lead={<StatusDot tone={s.tone} hideLabel>{s.label}</StatusDot>}
                title={p.name} onTitle={() => actions.show(p.id)} meta={meta}
                end={<OpenActions project={p} onOpen={(t) => actions.open(p.id, t)} />} />
            );
          })}
        </Ledger>
      )}
    </MosaicCell>
  );
}
