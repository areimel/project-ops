import { brand } from "../../../shared/brand";
import { Button } from "../../components/common/Button";
import { Barcode, HazardBand, RegMarks, Stamp } from "../../components/common/Graphics";
import { fileSerial } from "../../components/common/graphicsModel";
import { Readout, ReadoutRow } from "../../components/common/Readout";
import { Spinner } from "../../components/common/Spinner";
import { plural } from "../../utils/plural";
import { relativeTime } from "../projects/projectsModel";
import type { StatusCounts } from "./intelModel";
import "./statusPlate.css";

interface Props {
  counts: StatusCounts;
  /** How many scan folders are set. */
  roots: number;
  lastScan: number | null;
  now: number;
  scanning: boolean;
  onRescan(): void;
  /** The one-line summary from statusLine(). */
  tasks: { open: number; overdue: number };
  line: { clear: boolean; text: string };
}

const two = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD HH:MM" in local time. */
export function stamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A stable hex string from the counts, so the serial and barcode change only when the numbers do. */
const countsHex = (c: StatusCounts): string =>
  [c.total, c.active, c.paused, c.archived].map((n) => (n & 0xfff).toString(16).padStart(3, "0")).join("");

/** The hero of the dashboard: the portfolio at a glance, in one framed plate. */
export function StatusPlate({ counts, roots, lastScan, now, scanning, onRescan, tasks, line }: Props) {
  const id = countsHex(counts);
  const footer = lastScan === null
    ? "No scan yet"
    : `${plural(roots, "scan folder", "scan folders")} · last scan ${relativeTime(lastScan, now)}`;
  return (
    <section className="dashboard-plate" aria-label="Situation board">
      <RegMarks />
      <HazardBand>Situation board</HazardBand>
      <div className="dashboard-plate-body">
        <header className="dashboard-plate-head">
          <h1 className="dashboard-plate-name">{brand.name}</h1>
          <span className="dashboard-plate-asof">As of {stamp(now)}</span>
          <span className="dashboard-plate-serial">{fileSerial(id)}</span>
          <Barcode id={id} height={24} className="dashboard-plate-barcode" />
        </header>
        <p className={`dashboard-plate-line${line.clear ? "" : " is-alert"}`} role="status">
          <span className="label dashboard-plate-line-tag">Status</span>
          <span className="dashboard-plate-line-text">{line.text}</span>
        </p>
        <ReadoutRow ariaLabel="Project and task counts" className="dashboard-plate-readouts">
          <Readout size="lg" value={counts.total} label="Total" />
          <Readout size="lg" value={counts.active} label="Active" />
          <Readout size="lg" value={counts.paused} label="Paused" />
          <Readout size="lg" value={counts.archived} label="Archived" />
          <Readout size="lg" value={counts.dirty} label="Uncommitted" tone={counts.dirty > 0 ? "accent" : undefined} />
          <Readout size="lg" value={counts.missing} label="Missing" tone={counts.missing > 0 ? "danger" : undefined} />
          <Readout size="lg" value={tasks.open} label="Tasks" />
          <Readout size="lg" value={tasks.overdue} label="Overdue" tone={tasks.overdue > 0 ? "danger" : undefined} />
        </ReadoutRow>
        <footer className="dashboard-plate-foot">
          <span className="dashboard-plate-foot-text">{footer}</span>
          {scanning && <span className="dashboard-plate-scanning"><Spinner label="Scanning" /><Stamp>Scanning</Stamp></span>}
          <Button variant="quiet" icon="refresh" disabled={scanning} onClick={onRescan}>Rescan</Button>
        </footer>
      </div>
    </section>
  );
}
