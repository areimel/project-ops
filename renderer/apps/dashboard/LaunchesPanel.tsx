import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import type { Launch } from "./intelModel";
import { PanelCount, PanelHint } from "./PanelParts";
import "./panels.css";

interface Props {
  schedule: { upcoming: Launch[]; recent: Launch[] };
  onShow(id: string): void;
  span?: number;
  narrowSpan?: 6 | 12;
}

const SOON_DAYS = 14;

export function LaunchesPanel({ schedule, onShow, span, narrowSpan }: Props) {
  const { upcoming, recent } = schedule;
  const count = upcoming.length + recent.length;
  return (
    <MosaicCell label="Launches" end={count > 0 ? <PanelCount>{count}</PanelCount> : undefined} span={span} narrowSpan={narrowSpan}>
      {count === 0 ? (
        <PanelHint>No launch dates. Add one in a project's site details.</PanelHint>
      ) : (
        <Ledger ariaLabel="Launch dates">
          {upcoming.map((l) => (
            <LedgerRow
              key={`up-${l.projectId}`}
              lead={<span className={`dashboard-launch-code${l.days <= SOON_DAYS ? " tone-accent" : ""}`}>{l.days === 0 ? "Today" : `T-${l.days}`}</span>}
              title={l.name}
              onTitle={() => onShow(l.projectId)}
              meta={l.date}
            />
          ))}
          {recent.map((l) => (
            <LedgerRow
              key={`past-${l.projectId}`}
              muted
              lead={<span className="dashboard-launch-code">{`T+${-l.days}`}</span>}
              title={l.name}
              onTitle={() => onShow(l.projectId)}
              meta={l.date}
            />
          ))}
        </Ledger>
      )}
    </MosaicCell>
  );
}
