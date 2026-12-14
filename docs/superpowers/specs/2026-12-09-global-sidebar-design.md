# Global sidebar navigation: design

Date: 2026-12-09. Supersedes the dashboard's own sidebar ("Field log") from the full-width layout.

## Context

The Dashboard has a left sidebar (`renderer/apps/dashboard/DashboardSidebar.tsx`, "Field log") that holds Dashboard-only panels: Needs attention, Recent, Launches and the Resources teaser. The owner wanted it to become the app's **global navigation**, and the last session didn't deliver that. This change:

- moves the Dashboard panels back into the Dashboard's main body;
- lifts a new sidebar into the shell (`AppShell`), so it shows on every screen;
- moves the screen links out of the title bar into the sidebar;
- adds two widgets: count badges on the links and quick actions.

It should also leave less code and one consistent pattern.

## Decisions (made with the owner)

| Question | Decision |
|---|---|
| Title bar screen buttons | **Removed.** The sidebar is the only screen switch. The title bar keeps the wordmark, the current screen name, command search, Appearance, the menu, Settings and the window buttons. |
| Folding | **Folds to an icon rail.** Full width is about 220 px (icon, label, badge and widgets). Folded it is about 48 px: icons, badges and tooltips. The choice is stored for the whole app, and a narrow window starts folded. This matters on Projects and Styleguide, which keep their own left rails. |
| Dashboard panels | **Two mosaic rows in the main body.** Under the situation board: Needs attention beside Launches. After Pinned: Recent beside Resources. Then Stack beside Category, as now. |
| Widgets | **Badges on the links** and **quick actions**. |
| Quick actions | **A: go to the screen, then run the existing command.** New task opens the Tasks board and then runs `tasks.new`. Add folder opens Projects and then runs `projects.add-folder`. Rescan runs where you are, through `useProjects().scan`, and shows a spinner and the last scan time. |

Approaches I considered for quick actions:
- **B:** host the task dialog in the sidebar. Rejected: the task dialog would be hosted in two places.
- **C:** Rescan only. Rejected: it covers only one of the three actions.

## Design

**Sidebar (`renderer/shell/Sidebar.tsx`, `renderer/shell/sidebar.css`)**
- AppShell's grid gains a column: `"titlebar titlebar" "sidebar content" "footer footer"`. The column width is `var(--nav-w)` or `var(--nav-rail-w)`, and it animates as `SplitPane` does (none under `prefers-reduced-motion`).
- Top: the fold toggle.
- Then `<nav aria-label="Screens">`, one button per app in `APPS` (registry order, so the dev-only Styleguide comes last). Each button shows the app's `icon` and `name`, a badge, `aria-current="page"` when active, and the `hint()` tooltip from `go.<id>`. The active link gets the `--select-bar` accent bar.
- The e2e helper (`e2e/app.ts:95`) finds the links by role `navigation` named "Screens" and button name with `exact: true`, so the accessible name must stay exactly the app's name. The badge is `aria-hidden`, and its meaning goes in `aria-describedby`/`title`.
- Then a "Quick actions" group (hidden when folded, or shown as icon-only buttons): New task, Add folder, Rescan, then the scan state ("Scanning…" with a `Spinner`, or "Last scan 3 h ago", using `relTime`/`lastScanAt`).
- Settings opens from the title bar, as now. In Settings, no link is current.
- Look (applying the frontend-design skill): stay inside the Kojima industrial system. Labels use the mono `label` look, the surface is `--bg` with a `--line` right border, badges are `.tone-*` boxes like today's rail count. Tokens only, 2 px radii.

**Fold state**: `git mv renderer/apps/dashboard/sidebarState.ts renderer/shell/sidebarState.ts`, with a new key `shell.sidebar.v1`. The old `dashboard.sidebar.v1` value is ignored. Move its test to `tests/shell/` or keep it in `tests/` beside the other shell tests.

**Badges (pure `renderer/shell/navBadges.ts`, tested)**: `navBadges(input) → Record<appId, {count, tone} | null>`.
- dashboard: the attention item count, with the tone of the first item.
- tasks: overdue count in danger tone, otherwise open count in muted tone (`tasksIntel`).
- resources: services over a limit in danger tone, otherwise at 80 % or more in accent tone. Reuse the `meterLevel` logic in `resourcesModel.ts`.
- projects: missing folders in danger tone, otherwise none.

**DRY the attention list**: move the `attention` computation now inline in `DashboardApp.tsx` (`withTaskAttention(attentionItems…)` + `usageAttention`) into one hook, `renderer/apps/dashboard/useAttention.ts` (`useAttention(now)`). The Dashboard and the sidebar both use it. The stores are module-level singletons (`pushStore`), so reading them in the shell costs no extra IPC. Add a small `useNow()` (minute tick), which the hook and the Dashboard share in place of the inline `setInterval`.

**Navigate then run (`renderer/shell/handlerRegistry.ts`)**: add `runWhenReady(id)`.
- If the id is registered now, run it at once.
- Otherwise hold it as pending and run it on the first `register()` that adds the id, then clear it.
- A later `navigate` or a second `runWhenReady` replaces the pending id, so a guard-cancelled move never fires later.
- Covered in `tests/handlerRegistry.test.ts`.
- The sidebar calls `navigate({type:"open", appId})` and then `registry.runWhenReady(cmd)`.

**Dashboard**: delete `DashboardSidebar.tsx`, `sidebar.css` and the `SplitPane` use. `.dashboard-page` becomes the scrolling root. Order: SituationBoard, then a Mosaic (AttentionPanel span 6 + LaunchesPanel span 6, stacked when narrow), Pinned, a Mosaic (RecentLedger span 6 + ResourcesTeaser span 6), Breakdowns. Check that each panel accepts `span`/`narrowSpan` as `BreakdownPanel` does; add them where missing. With no projects: the empty state, the task feed and the Resources teaser.

**Title bar**: remove the `apps`/`activeApp`/`onOpenApp` props and the `titlebar-nav*` CSS. Always show `titlebar-name`.

**Non-goals**: no new widgets beyond badges and quick actions, no change to the Projects FilterRail or the Styleguide IndexRail, and no pinned list in the sidebar.

