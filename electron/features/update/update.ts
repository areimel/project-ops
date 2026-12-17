// The app's own updates: checks GitHub for a newer stable release through electron-updater, downloads its package
// (verified against the SHA-512 in latest-linux.yml) and installs it. Only a packaged build checks; only a packaged
// Linux .deb installs (updateCore.ts `installSupport`); elsewhere the page shows the fallback commands and the
// release page. One step at a time: a check, a download or an install. The pure part is updateCore.ts.
import { app, clipboard } from "electron";
import { CancellationToken, autoUpdater, type ProgressInfo } from "electron-updater";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { brand } from "../../../shared/brand";
import { IDLE_UPDATE, releasePageUrl, updateCommands, type UpdateState } from "../../../shared/update";
import { emit } from "../../ipc/handle";
import { getSettings } from "../../store/settings";
import { openExternalHttps } from "../links";
import { log } from "../logger";
import {
  FIRST_CHECK_DELAY_MS, TICK_MS, fakeState, installSupport, isFakePhase, releaseFromInfo, shouldCheck, updateErrorText, type FakePhase, type UpdateStep,
} from "./updateCore";

let state: UpdateState = IDLE_UPDATE;
let lastCheckAt: number | null = null;
let step: UpdateStep | null = null;          // the step running now; an `error` event is read against it
let cancel: CancellationToken | null = null;
let fake: FakePhase | null = null;           // APP_UPDATE_FAKE, unpackaged builds only
let firstTimer: ReturnType<typeof setTimeout> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let fakeTimer: ReturnType<typeof setInterval> | null = null;

export const updateState = (): UpdateState => ({ ...state });

function setState(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch };
  emit("update:state-changed", updateState());
}

/** `resources/package-type`, written by electron-builder for a .deb, .rpm or pacman build; null when absent. */
function packageType(): string | null {
  try { return readFileSync(join(process.resourcesPath, "package-type"), "utf8").trim(); } catch { return null; }
}

const busy = (): boolean => step !== null;

/** Looks for a newer stable release now. Quiet when a step already runs or a package is ready. */
export async function checkForUpdate(): Promise<void> {
  if (!state.enabled) throw new Error("Updates are checked only in the packaged app.");
  if (busy() || state.phase === "ready" || state.phase === "installing") return;
  step = "check";
  setState({ phase: "checking", error: null });
  try {
    if (fake) {
      await new Promise((r) => setTimeout(r, 600));
      state = fakeState(fake === "current" ? "current" : "available", state, Date.now());
      setState({});
      return;
    }
    const result = await autoUpdater.checkForUpdates();
    const release = result ? releaseFromInfo(result.updateInfo, state.current) : null;
    setState(release ? { phase: "available", release } : { phase: "current", release: null });
  } catch (e) {
    log.warn("update", "The update check failed.", e instanceof Error ? e.message : String(e));
    setState({ phase: state.release ? "available" : "idle", error: updateErrorText(e, "check") });
  } finally {
    lastCheckAt = Date.now();
    step = null;
    setState({ checkedAt: lastCheckAt });
  }
}

/** A stand-in download: ten steps of progress, then ready. */
function fakeDownload(): Promise<void> {
  return new Promise((resolve) => {
    fakeTimer = setInterval(() => {
      const percent = Math.min(100, (state.percent ?? 0) + 10);
      if (percent < 100) { setState({ percent }); return; }
      if (fakeTimer) clearInterval(fakeTimer);
      fakeTimer = null;
      setState({ phase: "ready", percent: 100 });
      resolve();
    }, 250);
  });
}

/** Downloads the known release's package. Throws an owner-readable error when this copy cannot install. */
export async function downloadUpdate(): Promise<void> {
  if (!state.release || state.phase !== "available" || busy()) return;
  if (!state.canInstall) throw new Error(state.installNote ?? "The app cannot install updates here.");
  step = "download";
  setState({ phase: "downloading", percent: 0, error: null });
  const token = new CancellationToken();
  cancel = token;
  try {
    if (fake) { await fakeDownload(); return; }
    await autoUpdater.downloadUpdate(token);
    if (!token.cancelled) setState({ phase: "ready", percent: 100 });
  } catch (e) {
    if (token.cancelled) return;
    log.warn("update", "The update download failed.", e instanceof Error ? e.message : String(e));
    setState({ phase: "available", percent: null, error: updateErrorText(e, "download") });
  } finally {
    if (cancel === token) cancel = null;
    step = null;
  }
}

/**
 * Installs the downloaded package and restarts. The package manager asks for the password (pkexec) and the app
 * then quits through the usual path, so the close guard can still ask about unsaved work. A failure comes back as
 * an `error` event (handled in `initUpdate`) and leaves the package ready for another try.
 */
export function installUpdate(): void {
  if (state.phase !== "ready" || !state.canInstall || busy()) return;
  step = "install";
  setState({ phase: "installing", error: null });
  // Give the page a moment to paint "Installing" before the password prompt (a synchronous child) holds main.
  setTimeout(() => {
    if (fake) {
      log.info("update", `Stand-in install of ${state.release?.version ?? "?"}: nothing is installed.`);
      step = null;
      setState({ phase: "ready" });
      return;
    }
    try {
      autoUpdater.quitAndInstall(false, true);
    } catch (e) {
      failInstall(e);
    }
  }, 300);
}

function failInstall(e: unknown): void {
  log.warn("update", "The update install failed.", e instanceof Error ? e.message : String(e));
  step = null;
  setState({ phase: "ready", error: updateErrorText(e, "install") });
}

/** Opens the known release's page (or the releases list) in the browser. */
export function openReleasePage(): void {
  openExternalHttps(releasePageUrl(state.release?.version ?? null));
}

/** Writes the fallback's terminal commands to the clipboard; throws when this system has none. */
export function copyUpdateCommands(): void {
  const commands = state.release ? updateCommands(state.release.version, process.platform) : null;
  if (!commands) throw new Error("There are no commands for this system. Use the release page.");
  clipboard.writeText(commands.join("\n"));
}

function tick(): void {
  if (!shouldCheck({ enabled: state.enabled && !fake, setting: getSettings().updateCheck, phase: state.phase, lastCheckAt, now: Date.now() })) return;
  checkForUpdate().catch((e) => log.warn("update", "A scheduled update check could not start.", e instanceof Error ? e.message : String(e)));
}

/** Sets the state for this build and, in a packaged one, starts the daily check (the first one minute after start). */
export function initUpdate(): void {
  if (firstTimer || tickTimer) return;
  const fakeEnv = process.env[`${brand.envPrefix}_UPDATE_FAKE`];
  fake = !app.isPackaged && isFakePhase(fakeEnv) ? fakeEnv : null;
  const support = installSupport({ packaged: app.isPackaged, platform: process.platform, packageType: app.isPackaged ? packageType() : null });
  state = { ...IDLE_UPDATE, current: app.getVersion(), enabled: app.isPackaged, ...support };
  if (fake) {
    state = fakeState(fake, state, Date.now());
    log.info("update", `Update stand-in: ${fake}.`);
    return;
  }
  if (!app.isPackaged) return;

  const u = autoUpdater;
  u.autoDownload = false;
  u.autoInstallOnAppQuit = false;
  u.autoRunAppAfterInstall = true;
  u.allowPrerelease = false;
  u.allowDowngrade = false;
  u.logger = {
    info: (m?: unknown) => log.info("update", String(m)),
    warn: (m?: unknown) => log.warn("update", String(m)),
    error: (m?: unknown) => log.error("update", String(m)),
  };
  u.on("download-progress", (p: ProgressInfo) => {
    if (state.phase === "downloading") setState({ percent: Math.max(0, Math.min(100, Math.round(p.percent))) });
  });
  // Check and download failures also reject their promise and are handled there; an install failure arrives only here.
  u.on("error", (e: Error) => { if (step === "install") failInstall(e); });

  firstTimer = setTimeout(tick, FIRST_CHECK_DELAY_MS);
  tickTimer = setInterval(tick, TICK_MS);
  firstTimer.unref();
  tickTimer.unref();
}

/** Stops the schedule and any download. Called from the real shutdown path. */
export function shutdownUpdate(): void {
  if (firstTimer) clearTimeout(firstTimer);
  if (tickTimer) clearInterval(tickTimer);
  if (fakeTimer) clearInterval(fakeTimer);
  firstTimer = tickTimer = fakeTimer = null;
  cancel?.cancel();
  cancel = null;
}
