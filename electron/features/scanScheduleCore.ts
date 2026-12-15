// Pure decisions for the automatic scan of the scan folders (no electron). Tested in tests/main/scanScheduleCore.test.ts.
import type { Settings } from "../../shared/settings";
import { isRunDue } from "./scheduleCore";

export const FIRST_RUN_DELAY_MS = 20_000;   // the first automatic scan, this long after start
export const CHECK_INTERVAL_MS = 15_000;    // how often the schedule looks; the shortest interval is one minute

/** Milliseconds between automatic scans; 0 when the switch is off. */
export function scanIntervalMs(s: Pick<Settings, "autoScan" | "autoScanMinutes">): number {
  return s.autoScan ? s.autoScanMinutes * 60_000 : 0;
}

export interface AutoScanInput {
  settings: Pick<Settings, "autoScan" | "autoScanMinutes">;
  lastFinishedAt: number | null;  // when the last scan of any kind finished unsuperseded (a manual Rescan resets the clock)
  startedUpAt: number;            // when the schedule began; no scan before FIRST_RUN_DELAY_MS after it
  now: number;
  rootCount: number;
  scanning: boolean;              // a scan is running: an automatic one never supersedes it
}

/** A schedule tick scans when the switch is on, there is a folder to scan, nothing is scanning and the time has come. */
export function shouldAutoScan(i: AutoScanInput): boolean {
  const ms = scanIntervalMs(i.settings);
  if (!(ms > 0) || i.rootCount === 0 || i.scanning) return false;
  if (i.lastFinishedAt === null) return i.now >= i.startedUpAt + FIRST_RUN_DELAY_MS;
  return i.lastFinishedAt > i.now || isRunDue(i.lastFinishedAt, ms, i.now);   // a time in the future: the clock was set back
}
