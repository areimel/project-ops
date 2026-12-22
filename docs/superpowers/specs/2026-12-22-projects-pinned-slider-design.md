# Projects page: pinned slider above, search bar below

Date: 2026-12-22. Status: approved.

## Context

On the Projects page the search / sort / size bar sits above the pinned cards. The large pinned cards fill the window, so changing a setting seems to do nothing until you scroll down to the grid. The pinned section also wraps into more rows with every pin.

Outcome: the bar sits directly above the grid it controls, and pinned projects become a one-row Swiper.js slider.

```
┌ rail ───┐ ■ PINNED                          [<] [>]
│Category │ ┌ large card ─────────┐ ┌ next card (peek)
│Status   │ │ atlas-site          │ │ harbor-api
│Tags     │ └─────────────────────┘ └─────────
│Stack    │ [Search] [Sort] [S|M|L|Table] 4/4  [Add folder][Rescan]  <- sticks to top
│         │ (active filter chips, part of the sticky bar)
└─────────┘ ┌ card ┐ ┌ card ┐ ┌ card ┐
```

**The owner's decisions**
- Search, sort, size and the filter rail affect only the grid, never the pinned slider.
- The bar sticks to the top while the grid scrolls.
- Slider cards stay large.
- The dashboard's Pinned section uses the same slider.

**What follows from "nothing affects pinned"** (today search, sort and the rail do affect it)
- The slider shows every pinned project by name, archived ones included, as the dashboard does now.
- The grid, the `4 / 4` count and the rail's counts cover unpinned projects only.
- If a filter matches only pinned projects, the empty grid says so: "1 pinned project matches. It is in the Pinned row above." This also covers links from the dashboard's breakdown and "uncategorised" rows.
- Clicking a tag or category on a pinned card filters the grid and scrolls the bar to the top, so the effect is visible.
- The "Other projects" heading goes (the bar now divides the page); the grid keeps it as its accessible name.
- No pinned projects: no slider, and the bar is at the top as today. All pinned: the grid area says every project is pinned.

**Approaches considered:** Swiper (picked, the owner's choice), native CSS scroll-snap (no mouse drag, more hand-built code), Swiper `cssMode` (native scrolling, but no mouse drag).

## Changes

### 1. Dependency
- `pnpm add swiper` (14.5.0, MIT, no dependencies). Import only `swiper/react`, `swiper/modules` (`A11y`, `Mousewheel`) and `swiper/css`. It is bundled, so the CSP does not change. Add its `THIRD_PARTY_NOTICES.md` entry.

### 2. `renderer/apps/projects/PinnedSlider.tsx` + `pinnedSlider.css` (new, the only file importing Swiper)
- Named "PinnedSlider" because `components/common/Slider` is already the range input.
- Props: `projects`, `now`, `actions`, `openTasks`, `selected?`, `end?` (the dashboard's "All projects" link). It renders the `SectionHead`, previous/next `IconButton`s (`chevron-left`, `chevron-right`) and the slides. Buttons are hidden when everything fits; at either end they use `aria-disabled`, so keyboard focus is not lost.
- Swiper: `slidesPerView="auto"`, 16 px gap, drag, `mousewheel={{ forceToAxis: true, releaseOnEdges: true }}` so vertical scrolling passes through. No loop or autoplay.
- Slide width `min(600px, 100% - peek)`; a single pinned card fills the row up to a cap.
- Semantics: `wrapperTag="ul"`, slides `tag="li"`; override the A11y defaults (`slideRole`, `slideLabelMessage`, live region) so list semantics survive. `ProjectCard` gets an `as` prop (default `li`) so the card inside is a `div`.
- Override `content-visibility: auto` on cards in the slider, otherwise the row changes height as cards come into view. Slides stretch to equal height. Pad the container so focus rings are not clipped.
- `speed: 0` under reduced motion: the app's CSS removes transitions, so Swiper would wait for an end event that never fires.
- When `selected` is one of its projects, slide to it instantly.

### 3. Models (pure, tested)
- `projectsModel.ts`: move `pinnedTiles` here from `dashboardModel.ts` (both screens use it); replace `pinnedSplit` with an unpinned list; drop pinned-first from `sortProjects`; add the empty-grid message helper, built on `filterProjects`.
- `filterState.ts`: `revealFilters` leaves the filters alone for a pinned project, since it is always visible.
- `useProjectFilters` is called with the unpinned list; its internals do not change.
- Reduced motion is now needed a fourth time: extract `renderer/utils/reducedMotion.ts` and use it in `TaskBoard`, `NewsStrip` and `useNewsVisit` too.

### 4. Layout: `ProjectsApp.tsx`, `projects.css`, `projectTable.css`
- One scroller holds the pinned section, a sticky `.projects-bar` (`ProjectsToolbar` + `ActiveFilters`, `--bg` background, `--z-chrome`), then the grid.
- Extract the scroller body to `ProjectsBrowser.tsx`, so `ProjectsApp` stays small.
- The bar's height varies (wrapping, chips): measure it with a `ResizeObserver` into `--projects-bar-h`. The table's sticky header uses it as `top`, the scroller as `scroll-padding-top`.
- The table is at least 960 px wide and scrolls sideways in the same scroller. Keep the slider and bar at the viewport's width and fixed on the left (container units plus sticky left).
- While a filter is set, give the grid area a minimum height, so the bar does not jump down as search results shrink.
- The Sort menu must open fully when the bar is low in the window; scroll the bar up on open if it does not.

### 5. Dashboard: `DashboardApp.tsx`
- Replace the pinned `ProjectGrid` with `PinnedSlider`; the "nothing is pinned" hint stays. Remove `ProjectGrid`'s large-pinned leftovers only where unused (the Large layout still needs `lg`).

### 6. Docs
- Short design doc `docs/superpowers/specs/2026-12-22-projects-pinned-slider-design.md` (first commit), `CHANGELOG.md` Unreleased, `CLAUDE.md` (layout, dashboard and projects-screen paragraphs), a styleguide pattern sheet for the slider, and the existing sheets that describe pinned cards.

## Verification

- `pnpm typecheck && pnpm test`, with updated tests for sort, reveal, pinned list and the empty-grid message.
- `pnpm test:e2e`: new spec with two or more pins: search leaves the slider unchanged, next/previous move it, the bar stays at the top after scrolling, a pinned-only match shows the message. Two `news.spec.ts` tests already fail because their fixtures are old; anything else is ours.
- Screenshots through `node scripts/capture.mjs` only (nested display), with extra projects pinned from `--eval`: Projects at 1280x800, a wide window and under 860 px; Small and Table layouts scrolled; dark and light; dashboard; 0, 1 and several pins.
- In the page: Tab through slides (each comes into view), `/` focuses search, a deep link and "All projects" return to a pinned card in the slider, and clicks on card buttons still work after a drag.
- `pnpm build:release` passes.
- Not checkable here: the feel of a real trackpad and mouse drag. Please try those by hand.
