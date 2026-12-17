// The pure part of the app's own updates (no electron): who can install, the release as the page sees it, the
// owner-readable errors, the schedule and the stand-in states for captures. Tested in tests/main/updateCore.test.ts.
import { UPDATE_LIMITS, isNewer, isVersion, type UpdatePhase, type UpdateRelease, type UpdateState } from "../../../shared/update";
import { cleanLines } from "../news/newsCore";
import { isRunDue } from "../scheduleCore";

export const FIRST_CHECK_DELAY_MS = 60_000;          // the first check, after start
export const CHECK_INTERVAL_MS = 24 * 3_600_000;     // then once a day
export const TICK_MS = 15 * 60_000;                  // how often the schedule looks

/** The steps a failure can come from; each has its own fallback text. */
export type UpdateStep = "check" | "download" | "install";

/**
 * Whether the in-app install works here. Only a packaged Linux build installed from the .deb (electron-builder
 * writes `resources/package-type`) has an updater that is built and tried; elsewhere the dialog shows the fallback.
 */
export function installSupport(o: { packaged: boolean; platform: string; packageType: string | null }): { canInstall: boolean; installNote: string | null } {
  if (!o.packaged) return { canInstall: false, installNote: "Updates install only in the packaged app." };
  if (o.platform !== "linux") return { canInstall: false, installNote: "Installing from the app is not built for this system yet. Download the new version from the release page." };
  if (o.packageType !== "deb") return { canInstall: false, installNote: "This copy was not installed from a .deb package, so the app cannot replace it. Use the commands below." };
  return { canInstall: true, installNote: null };
}

/** The fields of electron-updater's UpdateInfo this file reads (builder-util-runtime is not a direct dependency). */
export interface UpdateInfoLike {
  version: string;
  releaseDate?: string;
  releaseNotes?: string | ReadonlyArray<{ version: string; note: string | null }> | null;
}

/** The release as the page sees it; null when the feed's version is not a version or is not newer than `current`. */
export function releaseFromInfo(info: UpdateInfoLike, current: string): UpdateRelease | null {
  const version = typeof info.version === "string" ? info.version.replace(/^v/, "") : "";
  if (!isVersion(version) || !isNewer(version, current)) return null;
  const raw = Array.isArray(info.releaseNotes)
    ? info.releaseNotes.map((n) => `<p>${n.version}</p>${n.note ?? ""}`).join("")
    : info.releaseNotes;
  const time = typeof info.releaseDate === "string" ? Date.parse(info.releaseDate) : NaN;
  return {
    version,
    date: Number.isFinite(time) ? new Date(time).toISOString() : null,
    notes: cleanLines(raw, UPDATE_LIMITS.notes),
  };
}

const FALLBACK: Record<UpdateStep, string> = {
  check: "Could not check for updates. Try again later.",
  download: "The download did not finish. Try again, or use the commands below.",
  install: "The install did not finish. Try again, or use the commands below.",
};

/** Owner-readable text for a failure in `step`; the raw message is for the log only. */
export function updateErrorText(e: unknown, step: UpdateStep): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ERR_NETWORK_CHANGED|ERR_CONNECTION/i.test(msg)) {
    return "No connection to GitHub. Check the network and try again.";
  }
  if (/ETIMEDOUT|ERR_TIMED_OUT|timeout/i.test(msg)) return "GitHub took too long to answer. Try again later.";
  if (/\b403\b|rate limit/i.test(msg)) return "GitHub is limiting requests for now. Try again in an hour.";
  if (step === "check" && /\b404\b|No published versions|Cannot find latest|latest-linux\.yml/i.test(msg)) {
    return "No release with an update file was found on GitHub.";
  }
  if (/sha512 checksum mismatch|checksum/i.test(msg)) return "The download did not match its checksum, so it was not installed. Try again.";
  if (step === "install" && /dismissed|not authorized|\b126\b|\b127\b|cancel/i.test(msg)) {
    return "The password prompt was closed, so nothing was installed.";
  }
  if (step === "install" && /Neither dpkg nor apt/i.test(msg)) return "This system has no dpkg or apt, so the app cannot install the package.";
  return FALLBACK[step];
}

/** A scheduled check runs when the setting is on, nothing else is going on and a day has passed since the last one. */
export function shouldCheck(o: { enabled: boolean; setting: boolean; phase: UpdatePhase; lastCheckAt: number | null; now: number }): boolean {
  if (!o.enabled || !o.setting) return false;
  if (o.phase !== "idle" && o.phase !== "current" && o.phase !== "available") return false;
  return isRunDue(o.lastCheckAt, CHECK_INTERVAL_MS, o.now);
}

// ---- stand-ins (APP_UPDATE_FAKE, unpackaged builds only)

export const FAKE_PHASES = ["current", "available", "downloading", "ready", "error"] as const;
export type FakePhase = typeof FAKE_PHASES[number];
export const isFakePhase = (x: unknown): x is FakePhase => typeof x === "string" && (FAKE_PHASES as readonly string[]).includes(x);

/** A release one minor version above `current`, with notes, for captures and the e2e spec. */
export function fakeRelease(current: string): UpdateRelease {
  const [maj, min] = isVersion(current) ? current.split(".").map(Number) : [0, 0];
  return {
    version: `${maj}.${min + 1}.0`,
    date: "2026-12-16T12:00:00.000Z",
    notes: "- Update notices: the app tells you when a new version is out\n- Install the update from the app on Linux\n- Fixes and small improvements",
  };
}

/** The state a stand-in phase starts in; the fake build can then download and "install" like the real one. */
export function fakeState(phase: FakePhase, base: UpdateState, now: number): UpdateState {
  const release = phase === "current" ? null : fakeRelease(base.current);
  const s: UpdateState = { ...base, enabled: true, release, percent: null, error: null, checkedAt: now, canInstall: true, installNote: null };
  if (phase === "error") return { ...s, phase: "available", error: FALLBACK.download };
  if (phase === "downloading") return { ...s, phase, percent: 42 };
  return { ...s, phase };
}
