import { Barcode } from "../../components/common/Graphics";
import { fileSerial } from "../../components/common/graphicsModel";
import { Button } from "../../components/common/Button";
import { Readout, ReadoutRow } from "../../components/common/Readout";
import { Spinner } from "../../components/common/Spinner";
import type { UsageRefreshState } from "../../../shared/usage/services";
import { stamp } from "../../utils/format";
import { timeAgo } from "../../utils/timeAgo";
import { nextRefreshLabel, type PlateCounts } from "./resourcesModel";

interface Props {
  counts: PlateCounts;
  refresh: UsageRefreshState;
  now: number;
  /** Any live service with a token: without one there is nothing to refresh. */
  canRefresh: boolean;
  onRefresh(): void;
  /** False while the Usage meters feature is off: the header alone. */
  usage: boolean;
}

const hex = (c: PlateCounts): string => [c.services, c.nearLimit, c.over, c.renewalsSoon].map((n) => (n & 0xfff).toString(16).padStart(3, "0")).join("");

/** The situation plate: name, as-of, serial and barcode, four readouts, and when usage was and will be fetched. */
export function ResourcesPlate({ counts, refresh, now, canRefresh, onRefresh, usage }: Props) {
  const id = hex(counts);
  return (
    <div className="resources-plate">
      <header className="resources-plate-head">
        <h1 className="resources-plate-name">Resources</h1>
        <span className="resources-plate-asof">As of {stamp(now)}</span>
        <span className="resources-plate-serial">{fileSerial(id)}</span>
        <Barcode id={id} height={24} className="resources-plate-barcode" />
      </header>
      {usage && <>
      <ReadoutRow ariaLabel="Service counts" className="resources-plate-readouts">
        <Readout size="lg" value={counts.services} label="Services" />
        <Readout size="lg" value={counts.nearLimit} label="Near limit" tone={counts.nearLimit > 0 ? "accent" : undefined} />
        <Readout size="lg" value={counts.over} label="Over" tone={counts.over > 0 ? "danger" : undefined} />
        <Readout size="lg" value={counts.renewalsSoon} label="Renewals, 30 d" tone={counts.renewalsSoon > 0 ? "accent" : undefined} />
      </ReadoutRow>
      <footer className="resources-plate-foot">
        <span className="resources-plate-foot-text">
          {refresh.lastRunAt === null ? "Not refreshed yet" : `Last refresh ${timeAgo(refresh.lastRunAt, now)}`}
          {" · next "}{nextRefreshLabel(refresh.nextRunAt, now)}
        </span>
        {refresh.running && <span className="resources-plate-running"><Spinner label="Refreshing" />Refreshing</span>}
        <Button variant="quiet" icon="reload" disabled={refresh.running || !canRefresh}
          title={canRefresh ? undefined : "Add a token to a GitHub or Cloudflare service first."} onClick={onRefresh}>Refresh</Button>
      </footer>
      </>}
    </div>
  );
}
