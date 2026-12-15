# Scan folders: automatic rescan — design

Date: 2026-12-15. Size: a small change (short design).

## Intent
Project data (git state, new and missing folders) only changed when the owner pressed Rescan. The owner wants the scan folders rescanned on their own, so the cards and the dashboard stay current without a click.

## Decisions (the owner's)
- On by default, every 15 minutes.
- Interval choices: 2 hours, 1 hour, 30 minutes, 15 minutes, 5 minutes, 1 minute.
- Settings > Projects: a "Rescan automatically" switch and a "Rescan every" dropdown, disabled while off; the interval is kept while off.
- With the switch on, the first automatic scan runs shortly after launch (this replaces the old "no scan at startup" rule).

## Approaches
- **Main-process schedule (chosen).** A timer in main, like `usageRun.ts` and `newsRun.ts`, on `scheduleCore.ts`. Main already owns the scan's supersede counter and every other schedule.
- Page timer calling `projects:scan`: rejected; a reload would drop or duplicate it, and it splits scheduling across two sides.

## How it works
- Settings `autoScan` (boolean, default true) and `autoScanMinutes` (whole minutes 1..1440, default 15) in `shared/settings.ts`.
- `electron/features/scanScheduleCore.ts` (pure, tested): `shouldAutoScan` — on, at least one root, no scan running, 20 s after start for the first, then a full interval after the last scan of any kind finished without being superseded (a manual Rescan restarts the wait; a failed scan does not retry every tick; a clock set back counts as due). The page reads the running state on load through `projects:scanning`.
- `electron/features/scanSchedule.ts`: a 15 s `unref`'d interval; a due tick calls `scan()`; superseded runs are ignored, failures logged, never toasted. Stopped from `shutdownProjects()` on the real shutdown path.
- An automatic scan never supersedes a running one, so the owner's Rescan always wins; Rescan may supersede an automatic scan, as before.

## Non-goals
- No "next scan at" display, no per-root intervals, no pause while hidden in the tray.

## Left to the builder
- Copy of the hints; check timing (15 s); file layout.
