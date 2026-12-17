// What the page says about the app's own updates: the footer cell, the update dialog, Settings > About and the
// toast. Pure: no React, no DOM, no clock (functions that need the time take `now`). Tested in tests/updateModel.test.ts.
import { brand } from "../../../shared/brand";
import { showsUpdateNotice, updateCommands, type UpdateState } from "../../../shared/update";
import { timeAgo } from "../../utils/timeAgo";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "12 Dec 2026" (as the task due dates read) from the release's ISO date (its calendar day as written, not shifted to local time); null when there is none. */
export function updateDateText(date: string | null): string | null {
  const m = date ? /^(\d{4})-(\d{2})-(\d{2})/.exec(date) : null;
  if (!m) return null;
  const month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS[month - 1]} ${m[1]}`;
}

/** The footer cell's text while a notice shows: "Update v0.2.0", "Downloading 42 %", "Restart to update", "Installing…". */
export function updateCellLabel(state: UpdateState): string {
  const v = state.release?.version ?? "";
  switch (state.phase) {
    case "downloading": return state.percent === null ? "Downloading" : `Downloading ${Math.round(state.percent)} %`;
    case "ready": return "Restart to update";
    case "installing": return "Installing…";
    default: return v ? `Update v${v}` : "Update";
  }
}

/** Whether "Check now" may run: a build that checks, and no check, download or install under way. */
export function canCheck(state: UpdateState): boolean {
  return state.enabled && state.phase !== "checking" && state.phase !== "downloading" && state.phase !== "installing";
}

/** The state in words for Settings > About ("Up to date, checked 3 h ago"). */
export function updateStatusText(state: UpdateState, now: number): string {
  if (!state.enabled) return "This copy does not check for updates (a development build).";
  const v = state.release?.version;
  const checked = state.checkedAt === null ? "" : `, checked ${timeAgo(state.checkedAt, now)}`;
  switch (state.phase) {
    case "checking": return "Checking for updates…";
    case "current": return `Up to date${checked}`;
    case "available": return `Version ${v} is available${checked}`;
    case "downloading": return state.percent === null ? `Downloading ${v}…` : `Downloading ${v}, ${Math.round(state.percent)} %`;
    case "ready": return `Version ${v} is downloaded and ready to install`;
    case "installing": return `Installing ${v}…`;
    default: return state.checkedAt === null ? "Not checked yet" : `Checked ${timeAgo(state.checkedAt, now)}`;
  }
}

// ---- the dialog

export type UpdateAction = "download" | "install" | "skip" | "later" | "check" | "open-release";
export interface UpdateButton { action: UpdateAction; label: string; variant: "primary" | "quiet"; start?: boolean }

export interface UpdateFallback {
  /** Why the app cannot install it here, or why to do it by hand. */
  note: string;
  /** The terminal commands (Linux), or null: the release page is the way. */
  commands: string[] | null;
}

export interface UpdateDialogModel {
  title: string;
  /** One sentence on where things stand. */
  status: string;
  /** Running and release versions, and the release date, as plate readouts. */
  facts: { label: string; value: string }[];
  /** 0..100 while downloading (null: the size is not known yet), undefined otherwise. */
  progress?: number | null;
  notes: string | null;
  error: string | null;
  fallback: UpdateFallback | null;
  buttons: UpdateButton[];
  /** The hazard band's plate text, while a release is known. */
  band: string | null;
}

const DEFAULT_NOTE = `${brand.name} cannot install updates itself in this copy.`;
const btn = (action: UpdateAction, label: string, variant: "primary" | "quiet" = "quiet", start = false): UpdateButton =>
  ({ action, label, variant, ...(start ? { start } : {}) });

/** The dialog for a state, on a platform (`window.app.platform`). */
export function updateDialogModel(state: UpdateState, platform: string): UpdateDialogModel {
  const r = state.release;
  const v = r?.version ?? null;
  const facts = [{ label: "Running", value: state.current ? `v${state.current}` : "–" }];
  if (v) facts.push({ label: "Release", value: `v${v}` });
  const date = updateDateText(r?.date ?? null);
  if (date) facts.push({ label: "Released", value: date });

  const base = { facts, notes: r?.notes.trim() ? r.notes : null, error: state.error, band: v ? `Update v${v}` : null };
  // The way by hand: when the app cannot install, or when its own try failed.
  const byHand = !!v && (!state.canInstall || state.error !== null);
  const fallback: UpdateFallback | null = byHand
    ? { note: !state.canInstall ? state.installNote ?? DEFAULT_NOTE : "You can also install it by hand.", commands: updateCommands(v, platform) }
    : null;

  switch (state.phase) {
    case "checking":
      return { ...base, fallback: null, title: "Checking for updates", status: "Looking for a newer release…", buttons: [btn("later", "Close")] };
    case "available":
      return {
        ...base, fallback, title: `Version ${v} is available`,
        status: state.canInstall ? "Install downloads the package and checks it; then restart to finish." : "Install it with the steps below.",
        buttons: [
          btn("skip", "Skip this version", "quiet", true), btn("later", "Later"),
          state.canInstall ? btn("download", state.error ? "Try again" : "Install", "primary") : btn("open-release", "Open release page", "primary"),
        ],
      };
    case "downloading":
      return {
        ...base, fallback: null, progress: state.percent, title: `Downloading ${v}`,
        status: "The download goes on if you close this.", buttons: [btn("later", "Close")],
      };
    case "ready":
      return {
        ...base, fallback, title: `Version ${v} is ready`,
        status: "The package is downloaded and checked. Restarting installs it; a password prompt will open first.",
        buttons: [btn("later", "Later"), btn("install", state.error ? "Try again" : "Restart to update", "primary")],
      };
    case "installing":
      return {
        ...base, fallback: null, title: `Installing ${v}`,
        status: "Installing… A password prompt will open, and the app restarts when it is done.", buttons: [],
      };
    case "current":
      return {
        ...base, fallback: null, title: `${brand.name} is up to date`,
        status: state.current ? `v${state.current} is the latest release.` : "You have the latest release.",
        buttons: [btn("check", "Check again", "quiet", true), btn("later", "Close", "primary")],
      };
    default:
      return {
        ...base, fallback: null, title: "Updates",
        status: state.enabled ? "No check has run yet." : "This copy does not check for updates.",
        buttons: state.enabled ? [btn("later", "Close"), btn("check", "Check now", "primary")] : [btn("later", "Close", "primary")],
      };
  }
}

// ---- the toast

/**
 * The version to announce with a toast, or null: a release the page should point at (not skipped), still only
 * found (a download the owner started needs no toast), and not announced yet in this session (`shown`).
 */
export function updateToastDue(state: UpdateState, skipped: string, shown: ReadonlySet<string>): string | null {
  if (state.phase !== "available" || !showsUpdateNotice(state, skipped)) return null;
  const v = state.release?.version ?? null;
  return v && !shown.has(v) ? v : null;
}

export const updateToastText = (version: string): string => `${brand.name} ${version} is available`;
