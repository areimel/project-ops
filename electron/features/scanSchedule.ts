// Rescans the scan folders on a schedule (Settings > Projects: autoScan, autoScanMinutes). The decision is pure
// (scanScheduleCore.ts); this file owns the timer. A tick never supersedes a running scan, so the owner's Rescan
// always wins; an automatic scan is quiet: a failure is logged, never toasted (the page toasts only its own Rescan).
import { isSuperseded } from "../../shared/superseded";
import { rootsStore } from "../store/projects";
import { getSettings } from "../store/settings";
import { log } from "./logger";
import { isScanning, lastScanFinishedAt, scan } from "./projectsScanRun";
import { CHECK_INTERVAL_MS, shouldAutoScan } from "./scanScheduleCore";

let timer: ReturnType<typeof setInterval> | null = null;
let startedUpAt = 0;

function rootCount(): number {
  try { return rootsStore().list().length; } catch { return 0; }   // a newer database: nothing to scan
}

function tick(): void {
  const due = shouldAutoScan({
    settings: getSettings(), lastFinishedAt: lastScanFinishedAt(), startedUpAt, now: Date.now(),
    rootCount: rootCount(), scanning: isScanning(),
  });
  if (!due) return;
  log.info("projects", "Automatic scan");
  scan().catch((e: unknown) => {
    if (!isSuperseded(e)) log.warn("projects", "An automatic scan failed.", e instanceof Error ? e.message : String(e));
  });
}

/** Starts the schedule: a check every 15 s; the first scan comes 20 s after start (scanScheduleCore.ts). */
export function initScanSchedule(): void {
  if (timer) return;
  startedUpAt = Date.now();
  timer = setInterval(tick, CHECK_INTERVAL_MS);
  timer.unref();
}

/** From the real shutdown path (shutdownProjects): no further ticks. A running scan is dropped there too. */
export function shutdownScanSchedule(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
