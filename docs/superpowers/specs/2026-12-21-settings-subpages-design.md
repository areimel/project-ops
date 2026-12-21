# Settings subpages with an in-page sub-nav

## Context
The Settings screen (`renderer/settings/SettingsScreen.tsx`) has grown into one long column of nine sections
(Projects, Appearance, Features, Plugins, News, Behaviour, Data, About, then plugin sections). The owner wants it
sorted into subpages with a sub-nav inside the Settings body (separate from the global sidebar), opening on a main
"General" subpage that holds the everyday options.

## Decisions (made with the owner)
- Subpages, in nav order: **General** (default), Projects, Appearance, Features, Plugins, News (only while the
  `news` feature is on), Data, About; then a small "Plugins" group heading with **one page per plugin** that
  registered settings sections (label = plugin name; all of that plugin's sections on its page).
- **General = everyday options**, each setting still in exactly one place:
  dark mode + follow system, code editor + terminal pickers, close to tray, daily update check (the whole
  `UpdatesField`). They move out of Appearance, Projects, Behaviour (gone) and About.
  - Appearance keeps: light/dark theme dropdowns, accent, app icon.
  - Projects keeps: scan folders, auto rescan, serial codes, "Check again" for installed programs.
  - About keeps: version facts, links, recent changes, credits.
- **The subpage is in the route** (approach A). Rejected: component-local state (menu "About" and deep links
  could not reach a subpage); one long page with anchor nav (still too long).
- No palette commands per subpage (non-goal). Plugin API `ctx.shell.navigate("settings")` unchanged (lands on General).
- Work on branch `feature/settings-subpages`; medium commit checkpoints tagged with the session slug; small team
  (3 subagents) per /subagent-teams; update and run e2e.

## Design

### Route and deep links (pure, tested)
- `renderer/shell/router.ts`: `Route = { view: "settings"; page: string } | ...`; action
  `{ type: "settings"; page?: string }` → page defaults to `"general"`. Deep link `{view:"settings", page?}` same.
  `leavesScreen`: settings→settings is not leaving. `holdsLink`: also hold a settings link whose page starts with
  `plugin.` until plugins have activated. Fix every `{ view: "settings" }` literal (AppShell, footerModel, tests).
- `shared/ipc/app.ts`: `DeepLink` gains `page?: string`; comment lists the new forms.
- `electron/features/deepLinkParse.ts`: `project-ops://settings/<page>` (page matches the app-id regex) →
  `{ view: "settings", page }`; `project-ops://settings/plugin/<pluginId>` → page `plugin.<pluginId>`; anything
  else under settings stays null. The page checks the page id; unknown falls back to General.
- AppShell: menu `onAbout` → `navigate({ type: "settings", page: "about" })`. Settings button / `shell.settings`
  / Escape behave as today (open → General; leave → home).

### Page model (pure, tested) — `renderer/settings/settingsPagesModel.ts`
- `SETTINGS_PAGES` (id, label, icon from `scripts/pixel-icons.json` known names), `settingsPages({ newsOn, plugins })`
  → ordered nav entries incl. the plugin group (plugins grouped by `pluginId`, label = owner name, ordered as the
  registry gives them), `resolvePage(page, entries)` → the page if present else `"general"`, `pluginPageId(id)`.
- Plugin section entries need the owner's name: read what `usePluginSettingsSections()` returns
  (`renderer/shell/registry/appRegistry.ts`, `registryModel.ts`); add the name to the returned shape if missing.

### Screen UI
- `SettingsScreen.tsx` becomes layout + routing only: reads `route` from `useShell()`, `resolvePage`, renders
  `SettingsNav` + the one page; nav click → `navigate({ type: "settings", page })`. Each page is a component
  rendered with its existing `SettingsSection` blocks (`SettingsSection` reused as-is).
- New `GeneralSection.tsx` (General page): `ThemeControls`' dark-mode + follow-system fields, `LauncherField`s,
  close to tray, `UpdatesField`. To avoid duplicating `ThemeControls`, split it into `ModeFields` and
  `ThemeFields` (the header's Appearance popover keeps using both via `ThemeControls`). Move `LauncherField`
  into its own file (`LauncherField.tsx`) so General imports it; Projects keeps "Check again".
- New `SettingsNav.tsx` (settings-only, not a common component, so no styleguide entry): `<nav aria-label="Settings
  pages">` of buttons with `aria-current="page"`, the same look as the global sidebar links (accent `--select-bar`,
  `--selected`, hover), group heading for plugin pages. Under ~760 px it becomes a horizontal scrolling tab row.
- `settings.css`: `.settings` becomes a two-column grid (nav ~13rem | content); content column scrolls on its own
  and resets scroll to top on page change; keep the existing field rules. Tokens only, 2 px radii, no motion
  besides hover/colour transitions (respect reduced motion as the sidebar does).
- Page heading: an `h1` with the page name (e.g. "General"), keeping the Black Ops One display look; `document.title`
  stays "Settings - Project Ops".

