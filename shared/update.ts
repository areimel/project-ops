// The app's own updates: the state main pushes to the page, and the pure rules both sides share (versions, the
// release page, the terminal commands of the fallback). No electron, no React. Tested in tests/update.test.ts.
import { brand } from "./brand";

/**
 * Where the update stands. `current`: no newer stable release (as of `checkedAt`); `available`: one was found;
 * `downloading` and `ready`: its package is being fetched or is verified on disk; `installing`: the package
 * manager runs and the app is about to quit.
 */
export type UpdatePhase = "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "installing";

export interface UpdateRelease {
  version: string;           // isVersion, newer than the running one
  date: string | null;       // the release's ISO date, when the feed gives one
  notes: string;             // plain text, one line per paragraph or list item, at most UPDATE_LIMITS.notes
}

export interface UpdateState {
  current: string;           // the running version
  enabled: boolean;          // false: this build cannot check at all (a dev build); the page shows no notice
  phase: UpdatePhase;
  release: UpdateRelease | null;   // set from `available` on
  percent: number | null;    // 0..100 while downloading
  error: string | null;      // owner-readable text of the last failure; the next step clears it
  checkedAt: number | null;  // when the last check finished
  canInstall: boolean;       // the in-app install works on this copy (a packaged Linux .deb)
  installNote: string | null;   // why it does not, when canInstall is false
}

export const UPDATE_LIMITS = { notes: 4000 } as const;

/** What the page holds before main answers: nothing to show. */
export const IDLE_UPDATE: UpdateState = {
  current: "", enabled: false, phase: "idle", release: null, percent: null, error: null, checkedAt: null, canInstall: false, installNote: null,
};

const VERSION = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,30}))?$/;

/** A plain semantic version (`1.2.3`, `1.2.3-beta.1`), no leading `v`, no build metadata. */
export function isVersion(x: unknown): x is string {
  return typeof x === "string" && VERSION.test(x);
}

/** Negative when `a` is older than `b`. A pre-release is older than its release; pre-release tags compare as text. */
export function compareVersions(a: string, b: string): number {
  const pa = VERSION.exec(a), pb = VERSION.exec(b);
  if (!pa || !pb) return 0;
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return Math.sign(d);
  }
  if (pa[4] === pb[4]) return 0;
  if (pa[4] === undefined) return 1;
  if (pb[4] === undefined) return -1;
  return pa[4] < pb[4] ? -1 : 1;
}

export const isNewer = (candidate: string, current: string): boolean =>
  isVersion(candidate) && isVersion(current) && compareVersions(candidate, current) > 0;

/** The GitHub releases list, from the brand's source link (electron-builder.yml `publish` names the same repository). */
export const RELEASES_URL = `${brand.links.source}/releases`;

/** A release's page; the list of releases when there is no version. */
export const releasePageUrl = (version: string | null): string =>
  version && isVersion(version) ? `${RELEASES_URL}/tag/v${version}` : RELEASES_URL;

/** The `.deb` file electron-builder names (`artifactName` in electron-builder.yml; x64 is `amd64` for a .deb). */
export const debFileName = (version: string): string => `${brand.packageName}_${version}_amd64.deb`;

/**
 * The terminal commands that install `version` by hand: the fallback when the app cannot install it. Linux only
 * (the one target that is built); null elsewhere, where the release page is the way.
 */
export function updateCommands(version: string, platform: string): string[] | null {
  if (platform !== "linux" || !isVersion(version)) return null;
  const file = debFileName(version);
  return [
    "cd ~/Downloads",
    `curl -LO ${RELEASES_URL}/download/v${version}/${file}`,
    `sudo apt install ./${file}`,
  ];
}

/** Whether the page should point at the update: a release is known, and the owner has not skipped this one. */
export function showsUpdateNotice(state: UpdateState, skipped: string): boolean {
  if (!state.enabled || !state.release) return false;
  if (state.phase === "available") return state.release.version !== skipped;
  return state.phase === "downloading" || state.phase === "ready" || state.phase === "installing";
}
