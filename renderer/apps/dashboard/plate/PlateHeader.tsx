import { brand } from "../../../../shared/brand";
import { Barcode } from "../../../components/common/Graphics";
import { fileSerial } from "../../../components/common/graphicsModel";
import type { StatusCounts } from "../intelModel";

const two = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD HH:MM" in local time. */
export function stamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A stable hex string from the counts, so the serial and barcode change only when the numbers do. */
export const countsHex = (c: StatusCounts): string =>
  [c.total, c.active, c.paused, c.archived].map((n) => (n & 0xfff).toString(16).padStart(3, "0")).join("");

/** The plate's name, "As of" time, serial and barcode. */
export function PlateHeader({ counts, now }: { counts: StatusCounts; now: number }) {
  const id = countsHex(counts);
  return (
    <header className="dashboard-plate-head">
      <h1 className="dashboard-plate-name">{brand.name}</h1>
      <span className="dashboard-plate-asof">As of {stamp(now)}</span>
      <span className="dashboard-plate-serial">{fileSerial(id)}</span>
      <Barcode id={id} height={24} className="dashboard-plate-barcode" />
    </header>
  );
}
