# Footer widgets: global refresh, last refreshed, short version

## Intent

The shell footer was a drawing title block (brand name, screen name, the screen's count, "Version X"). The owner wants it to be a working status bar: one button that refreshes all the app's data, a readout of how fresh that data is, a short version tag, and the news strip's pause button next to its lead. The brand and screen name go: the title bar already shows the screen name.

## Decisions (the owner's)

- The footer reads, left to right: `[NEWS][pause][ crawl ... ] | 12 projects | Refreshed 3 h ago | (refresh) | v1.2.3`.
- **Refresh refreshes everything**: a project rescan (when a scan folder exists), every live usage service (`usage:refresh(null)`) and every enabled news source (`news:refresh(null)`), started together.
- It runs **in the page**, through the existing channels: a hook (`useRefreshAll`) over `projects:scan`, `usage:refresh` and `news:refresh`. No new IPC; each part keeps its own guards, supersede counter and refresh state.
- **Last refreshed is the oldest part** that has ever run (the newest scan time over the projects, the usage run, the news run), so a stale scan is not hidden behind the 30-minute news run. The tooltip lists each part. While any part runs it reads "Refreshing…".
- The screen's count cell stays, and the save state still replaces the version while saving or after a failure.
- The sidebar's Rescan quick action and its "Last scan" line are removed; F5 (`projects.rescan`) stays.
- The news strip stays a generic common component; only its pause button moves from the right end to just after the lead.

## Approaches considered

- Refresh in the page (chosen) vs a new `app:refresh-all` main channel: the channel would own one combined state, but needs a validator, a push and a new channel for no behaviour the page hook cannot give.
- Last refreshed as the oldest part (chosen), the newest part (looks fresh while the scan is days old), or the last press of the button (ignores the automatic news and usage runs).

## Builder's calls

- The widgets live in `renderer/shell/footer/` (they read app data, so not `components/common/`); the pure part is `footerModel.ts`, tested.
- A short "time ago" formatter (`renderer/utils/timeAgo.ts`) is shared by the footer and the Resources freshness labels.
