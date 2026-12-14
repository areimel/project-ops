// The sidebar's quick actions: which scan line to show. Pure.
import { relativeTime } from "../apps/projects/projectsModel";

/** The line under the buttons: "Scanning…", "Last scan 3 days ago", or "No scan yet". */
export function scanLine(scanning: boolean, lastScan: number | null, now: number): string {
  if (scanning) return "Scanning…";
  return lastScan === null ? "No scan yet" : `Last scan ${relativeTime(lastScan, now)}`;
}

/** Rescan needs a scan folder to walk and no scan already running. */
export function canRescan(scanning: boolean, roots: number): boolean {
  return !scanning && roots > 0;
}
