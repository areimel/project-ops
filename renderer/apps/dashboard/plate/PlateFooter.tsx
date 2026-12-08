import { Button } from "../../../components/common/Button";
import { Stamp } from "../../../components/common/Graphics";
import { Spinner } from "../../../components/common/Spinner";
import { plural } from "../../../utils/plural";
import { relativeTime } from "../../projects/projectsModel";

interface Props {
  /** How many scan folders are set. */
  roots: number;
  lastScan: number | null;
  now: number;
  scanning: boolean;
  onRescan(): void;
}

export function PlateFooter({ roots, lastScan, now, scanning, onRescan }: Props) {
  const text = lastScan === null
    ? "No scan yet"
    : `${plural(roots, "scan folder", "scan folders")} · last scan ${relativeTime(lastScan, now)}`;
  return (
    <footer className="dashboard-plate-foot">
      <span className="dashboard-plate-foot-text">{text}</span>
      {scanning && <span className="dashboard-plate-scanning"><Spinner label="Scanning" /><Stamp>Scanning</Stamp></span>}
      <Button variant="quiet" icon="refresh" disabled={scanning} onClick={onRescan}>Rescan</Button>
    </footer>
  );
}
