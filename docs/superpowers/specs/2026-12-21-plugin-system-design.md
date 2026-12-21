# Plugin system and feature flags design

Date: 2026-12-21. Status: draft for the owner's approval. The code wins where it differs; differences are listed in a last section "As built" once the build is done.

## Context

The owner wants to add features and tools to Project Ops without a new app release, and wants other people to be able to do the same. Today every screen, command and theme is a fixed list compiled into the app (`renderer/apps/registry.ts`, `shared/commands.ts`, `shared/theme.ts`), and every core feature is always on.

This update adds two things that share one mechanism:

- **Plugins:** a folder in the app's data folder that the app reads at start. A plugin contributes data (themes, in this version) and may carry code that runs in the page.
- **Feature flags:** a typed list of the app's own features, each with a switch. This is Obsidian's "core plugins" idea: a core feature and a plugin are both "something that contributes screens, commands and panels, and can be switched off".

The first plugin is a theme pack (Solarized, Tokyo Night, Rosé Pine, Everforest). It runs no code and is the worked example for plugin authors.

Terms: a **plugin** is one folder with a `manifest.json`. A **data-only plugin** has no code entry. A **code plugin** has a `renderer` entry (JavaScript that runs in the page). A **contribution** is one thing a plugin or a core feature adds (a theme, a screen, a command, a settings section). A **feature** is one entry in the feature registry. **Restricted mode** is the switch that keeps every code plugin from loading. The **community list** is a JSON file in this repository that names the plugins anyone can install from inside the app.

Decisions the owner made:

- **Trust:** plugin code runs with full trust, as in Obsidian. There is no sandbox and no permission list.
- **Install:** from a local folder, and from an in-app community list.
- **Feature flags:** one registry. Stable features get owner switches; experimental ones sit in their own group.
- **First flags:** Tasks, Resources, News (needs Resources), Usage meters (needs Resources). Dashboard and Projects are always on.
- **First plugin:** a theme pack with Solarized, Tokyo Night, Rosé Pine and Everforest, each light and dark.
- **Node-side plugin code** (a plugin host process with file and network access) is a follow-up pull request. The manifest reserves its field now.
- **The community list** lives in this repository (`plugins/registry.json`), not a new one.
- **Shortcuts:** with a screen switched off, Ctrl/Cmd+1..9 follow the screens that remain.

My calls (not yet confirmed by the owner):

- Restricted mode is **on by default**, and a data-only plugin works while it is on. So the theme pack installs and runs with no trust decision at all.
- Themes are inline data in the manifest (colour values only), never a CSS file. A plugin's `styles.css` is treated as code and loads only for a code plugin.
- A community plugin's files live in this repository under `plugins/<id>/`, added by pull request. The app downloads only from `raw.githubusercontent.com`, and the review of that pull request is the review of the plugin.
- Plugin updates are manual (Check for updates, then Update per plugin). Nothing updates on a schedule.
- The community list is the first experimental feature (`community-plugins`, off by default, remove-by 2027-06-30), because it is new network code that has never run against the live host. Installing from a folder does not depend on it.
- `package.json` moves from `0.1.0` to `0.13.0`, so `minAppVersion` in a manifest means something. The changelog keeps its "Unreleased" heading (updates, news and this work ship together as 0.13.0 when the owner releases). The known gap "the first published release must set the real version" is closed by this.
- Plugin state and plugin data are not in the export file in this version. Reset clears them and leaves the plugin folders on disk.
- Restricted mode is held by main, not in the settings: it is not a settings key, so neither `settings:update` nor an import file can switch it off. Main asks with a native message box before it turns Restricted mode off and before it enables a code plugin, so a page that misbehaves (or a code plugin already running) cannot do either quietly.
- One screen per plugin in this version; its app id is the plugin id. A plugin that needs more views builds them inside its screen.
- Plugin commands are palette-only, with no keys, when registered on their own; commands that belong to the plugin's screen may have plain `keys` and are active only on that screen, exactly like a built-in app's commands. No native `accelerator`, and nothing in the native menu. A screen command whose key a shell command already uses is registered without the key, and the plugin's row says so.
- Page-code plugins get no network: the page's `connect-src 'none'` stays. Network and file access arrive with the Node-side host.
- No new runtime dependency. Hashing is `node:crypto`; there is no archive format, so no zip library.

## What is copied, and from where

- **VS Code:** the manifest is read without running any code, and a `contributes` block declares what the plugin adds. A colour theme is data: named colours plus a light or dark type. `activate(context)` and `deactivate()`; everything registered through the context is disposed when the plugin stops. A required compatibility field. An experimental API tier that stable plugins cannot use (reserved here as `apiVersion`).
- **Obsidian:** one folder per plugin with fixed file names (`manifest.json`, `main.js`, `styles.css`); `id`, `version` and `minAppVersion` in the manifest; per-plugin saved data; enable and disable without a restart; Restricted mode on by default; updates only when the owner asks; core features as switchable "core plugins"; a community list that is a JSON file in a GitHub repository.
- **Chromium:** an experimental flag has an owner and an expiry, and stops existing when it passes. Here a test fails once `removeBy` is in the past.
- **Martin Fowler, "Feature Toggles":** one decision point (`isFeatureOn`), flags as inventory with a removal date, "off" means the app without the feature, and a migration never depends on a flag.
- **Not copied:** unsandboxed code that is on by default (both apps); loading every plugin before the window is usable (Obsidian); a theme surface of hundreds of variables (Obsidian); automatic updates (VS Code); a marketplace service, publisher verification and remote hosts (VS Code).

## Approaches considered

1. **Full-trust code in the page, guarded by Restricted mode; Node-side host later (chosen by the owner).** Plugin JavaScript is an ES module loaded into the app's page. It can do what the page can do, including call every IPC channel. Simple to write plugins for, hot to enable and disable, and it is how Obsidian works. Cost: the page stops being "only our code" once Restricted mode is off, and the security model in `CLAUDE.md` gains a stated exception.
2. **Data now, sandboxed code later (my recommendation, not chosen).** Only validated data in this version; a later sandbox (a null-origin frame or a QuickJS runtime) with declared permissions. Keeps the security model intact, but nobody can add a screen or a command until the sandbox exists.
3. **Sandboxed code from the start (not chosen).** A permissioned broker API over `postMessage`. About three times the work, and the API has to be right before any plugin exists to test it against.

Within approach 1, two smaller choices:

- **How page code is loaded.** Chosen: main serves the plugin's two code files from a second host of the app scheme (`project-ops-app://plugins/<id>/main.js`) and the page loads them with `import()`. Rejected: sending source text over IPC and evaluating it, which would need `'unsafe-eval'` or `blob:` in `script-src`.
- **Core features and the plugin API.** Chosen: features and plugins feed one contribution registry in the page, but built-in features do not go through the public plugin API. Rejected: rewriting Tasks, Resources and News as real plugins; it is a large rewrite with no gain for the owner, and it would freeze internal code into a public API.

## Goals, non-goals, anti-goals

Goals:

- A plugin is a folder anyone can write by hand, with a manifest a person can read.
- A theme-only plugin is safe by construction: the app copies validated colour values and runs nothing.
- A code plugin can add a screen, a command and a settings section, and keep its own saved data.
- The owner can switch a core feature off and the app behaves as if it was never built, with its data kept.
- The format has room to grow: a manifest version, an API version, reserved fields and contribution points.

Non-goals (this version):

- The Node-side plugin host, so no file or network access for plugins.
- Sandboxing, permissions, code signing, a marketplace website.
- Plugin dependencies, translations, automatic updates, older-version fallback from the community list.
- Contribution points other than themes, screens, commands and settings sections (dashboard panels, news source types, launchers and link sets are reserved, not built).
- Plugin files hosted outside this repository.

Anti-goals (a failure even if the feature works):

- A broken or hostile plugin stops the app from starting, or loses the owner's data.
- A data-only plugin causes any code to run, or any style rule other than the 13 colour tokens to apply.
- Switching a feature off deletes or rewrites stored data, or a migration depends on a flag.
- Restricted mode can be switched off by anything but the owner's click in Settings.

## The security rule change

Today the rule is "the page runs only the app's own code". The new rule:

- **Restricted mode on (default):** unchanged. No plugin file is served or run. Plugin themes still work, because main validates them and the page receives only colour values.
- **Safe mode:** no plugin is read at all for that run, themes included.
- **Restricted mode off:** an enabled code plugin's `main.js` runs in the page with the app's own powers. It can call every IPC channel the app can, read every view, and change settings. It cannot reach the network (`connect-src 'none'`), and it does not receive real paths or tokens, because main still never returns them.

`CLAUDE.md`'s security model gets this as a named exception, with the guard rails:

- Restricted mode is held by main in the `meta` table (`plugins_restricted`, on unless the stored value says off) and changed only through `plugins:set-restricted`. Turning it off makes main show a native message box in plain words; only its confirm button changes the value. Reset puts it back on.
- Enabling a code plugin (`plugins:set-enabled`) makes main show a native message box naming the plugin and what code plugins can do. Enabling a data-only plugin and disabling anything need no prompt.
- The e2e fixture stubs these message boxes in main, as it already stubs the file dialogs.
- **Safe mode:** `--safe-mode` on the command line, or `APP_SAFE_MODE=1`, starts with every plugin off for that run (themes fall back to the default). Settings > Plugins says so. It works in a packaged build.
- **Activation guard:** main records that a plugin is starting before the page loads it and clears the record when the page reports success. A record still there at the next start means the last run died while that plugin was starting; the plugin is disabled with the text "This plugin did not finish starting last time, so it was switched off."
- A plugin whose `activate` throws or rejects, or takes more than 10 s, is deactivated, disabled and shown with its error. A screen or settings section that throws while rendering is caught by an error boundary of its own.
- Community installs are pinned by SHA-256 per file; a mismatch installs nothing.
- The CSP changes only by adding the plugin host to `script-src` and `style-src`. `connect-src`, `img-src`, `font-src`, `frame-ancestors` and the rest stay as they are.
- The plugin host serves two file names per plugin (`main.js`, `styles.css`), only for a plugin that is enabled, is a code plugin, and only while Restricted mode and safe mode are off. Everything else is 404.
- Folder checks follow the existing bounded-read rules: regular files only, no symlinks, hard byte caps (`smallFile.ts`).

Not closed, and to be documented: a code plugin can read the owner's project names, task text and site notes through the app's channels; it can change settings and data; with the Node-side host (later) the exposure grows to files and the network.

## Plugin package

A plugin is a folder `<userData>/plugins/<id>/` whose name equals the manifest `id`. Only these file names are ever read; anything else in the folder is ignored and never copied:

- `manifest.json` (required, at most 256 KB)
- `main.js` (the page code, at most 2 MB; read only when the manifest has `renderer`)
- `styles.css` (at most 512 KB; loaded only with a code plugin)
- `host.js` is reserved for the Node-side host and is ignored in this version.

Manifest (`shared/plugins/manifest.ts`, healed like every other record; an invalid required field makes the plugin "damaged", an invalid optional field is dropped):

```json
{
  "manifestVersion": 1,
  "id": "theme-pack",
  "name": "Theme pack",
  "version": "1.0.0",
  "minAppVersion": "0.13.0",
  "description": "Solarized, Tokyo Night, Rosé Pine and Everforest, light and dark.",
  "author": "Alec Reimel",
  "authorUrl": "https://github.com/areimel",
  "apiVersion": 1,
  "renderer": "main.js",
  "contributes": { "themes": [] }
}
```

- `id`: `^[a-z][a-z0-9-]{1,31}$`, never a reserved word (`shell`, `go`, `settings`, `home`, `app`, `plugins`, `features`) and never a built-in app id.
- `name` (at most 60 characters), `description` (at most 300), `author` (at most 80): plain text.
- `version` and `minAppVersion`: `x.y.z` (`isVersion` in `shared/update.ts`). `minAppVersion` above the running app makes the plugin "needs Project Ops <version>": listed, not enabled.
- `authorUrl`: https, through `healLink`; opened by id, never sent back as something the page opens itself.
- `apiVersion`: an integer. Required when `renderer` is set. The app supports `1`; a higher number makes the plugin "needs a newer app".
- `renderer`: must be exactly `"main.js"` when present. Its presence is what makes a plugin a code plugin.
- `main`: reserved for the Node-side host. When present the plugin's row says "Its background part needs a later version of Project Ops", and the rest of the plugin works.
- `contributes`: an object. Known keys are healed; unknown keys are ignored, so a newer plugin still loads in an older app. `activationEvents` is reserved.
- `manifestVersion`: `1`. A higher number is "made for a newer app".
- Limits (`PLUGIN_LIMITS`): 50 installed plugins, 12 themes per plugin.

## Themes as a contribution

`contributes.themes` is a list of:

```json
{
  "id": "solarized",
  "name": "Solarized",
  "variants": {
    "light": { "hard": { "bg": "#fdf6e3", "surface": "#eee8d5", "...": "13 tokens" }, "soft": { } },
    "dark": { "hard": { }, "soft": { } }
  }
}
```

- A variant is exactly the 13 base tokens (`BASE_TOKENS`), each `#rrggbb`. A variant with a missing or invalid token is dropped.
- A theme needs at least one valid variant. A mode may be missing (a dark-only theme is offered only in the Dark theme dropdown). Within a mode, a missing `soft` uses `hard` and the reverse.
- A plugin theme's id in settings is `<pluginId>.<themeId>` (`theme-pack.solarized`); built-in ids stay bare. `themeId` is `^[a-z][a-z0-9-]{0,31}$`.
- Main validates on install and on every scan, and runs `CONTRAST_RULES` on every variant. A failing variant is still usable; its count shows as "2 contrast warnings" on the plugin's row. The bundled theme pack must pass every rule (a test).

What changes in the theme code:

- `renderer/theme/color.ts`, `contrastRules.ts` and `tokenList.ts` move to `shared/` (main needs them to validate). The old import paths are updated, not re-exported.
- `ThemeId` stops being a closed union. `shared/theme.ts` keeps `THEMES` as the built-in list and gains a theme reference type (a string of the shape above), and `resolveVariant` takes the list of themes available now. A stored theme that is not available (plugin removed, disabled, safe mode) resolves to the default theme, and **the stored choice is kept**, so it comes back when the plugin does.
- `healSettingsPatch` accepts any well-formed theme reference for `lightTheme` and `darkTheme`.
- The dropdowns (`themeControlsModel.ts`) list options per mode, built-ins first, then plugin themes by name. A stored choice that is not available shows as "<name> (not installed)".
- The page turns the enabled plugin themes into one style rule set with the same selectors the built-in files use (`[data-theme][data-mode][data-contrast]`), in one `<style>` element the theme code owns. Values are already validated colours and ids are already validated names, so nothing else can enter the rule text.
- First paint: the window colour and the preload's theme argument are fixed when the window is created, before any scan. So when the stored theme in force names a plugin, main reads that one plugin's manifest (one bounded read, skipped in safe mode and when the plugin is disabled) before it creates the window; the full scan runs after. Main passes that variant's 13 values to the preload beside `--app-theme=`, `initialTheme` carries them (the preload accepts a well-formed theme reference, not only a built-in id), and `main.tsx` writes that one rule before React mounts. The window colour for a plugin theme is the variant's `bg`; `WINDOW_BG` stays the table for the built-in ones.
- `pnpm theme:check` accepts a plugin folder (`pnpm theme:check plugins/theme-pack`) and reports every rule for every variant.
- The styleguide's Palettes sheet shows plugin themes after the built-in ones.

## Feature flags

`shared/features.ts` is the one list:

```ts
{ id: "news", name: "News", description: "Status and release news from the sources you pick.",
  stage: "stable", default: true, dependsOn: ["resources"] }
```

- Fields: `id`, `name`, `description`, `stage` (`stable` or `experimental`), `default`, `dependsOn` (ids), and for experimental ones `owner` and `removeBy` (`YYYY-MM-DD`). A test fails when `removeBy` is in the past, so an experimental flag is either promoted or deleted.
- Stored as one settings key, `features`: a map of id to boolean holding only the owner's overrides. Unknown ids are dropped on heal.
- `isFeatureOn(id, overrides)` is the only decision point: the override or the default, and every feature in `dependsOn` must be on too. `shared/` owns it, so main and the page agree.
- The page reads it through `useFeature(id)`; main reads it from the settings it already holds and reacts to a settings change. There is no environment override: a capture or a test sets the `features` setting, so main and the page always agree.

The first features, and what "off" removes:

- **`tasks`:** the Tasks screen (sidebar, Go command, menu, deep link), the sidebar's New task action, the dashboard's task feed, the Tasks and Overdue readouts, the overdue attention row, the dossier's Tasks cell and the large card's open-task count. The `tasks:*` channels stay registered and the table is untouched.
- **`resources`:** the Resources screen and the dashboard's Resources teaser. News and Usage meters depend on it.
- **`news`:** the News section, the dashboard preview, the footer strip, the news attention rows, its part of the Resources badge, Settings > News and the two news commands. Main stops the news schedule and the global refresh skips news. The sources and the item cache are kept.
- **`usage`:** the usage panel, services and renewals on the Resources screen, the usage attention rows, its part of the Resources badge and the plate's readouts. Main stops the usage schedule and the global refresh skips usage. Services, meters and tokens are kept.
- **`community-plugins`** (experimental, off by default): the Browse button and the update check in Settings > Plugins, and the registry requests in main.

Rules:

- A feature that is off is hidden and idle. Its tables, its IPC handlers and its migrations stay. Turning it back on shows everything as it was.
- `AppDefinition` gains an optional `feature` id. A screen whose feature is off is not in the registry, so its link, its `go.` command and its menu items go with it, and a deep link to it opens the first screen.
- With Resources on and both News and Usage off, the Resources screen shows the links board alone.
- Settings > Features lists the stable features with a switch and a description each; a feature whose dependency is off is disabled with "Needs Resources". An Experimental group follows, with the stage shown as a badge.

## The contribution registry (page)

Today `APPS` is a constant. It becomes a small store in `renderer/shell/` that the shell reads through a hook:

- Sources, in order: the built-in apps whose feature is on, then the screens registered by active plugins (by plugin name, then by registration order), then the dev apps. `Ctrl/Cmd+1..9` follow that order.
- It also holds plugin commands and plugin settings sections.
- Its five readers change from the constant to the hook or to a snapshot function: `AppShell.tsx`, `AppMenu.tsx`, `useShellNav.ts`, `useShellCommands.ts` and `tests/registry.test.ts`. The pure part (ordering, id rules, the feature filter, the limits of 20 apps and 30 commands per app) is a model with tests.
- `menu:set-context` already tells main which apps exist; it is sent again whenever the registry changes.

## Plugin API v1 (page code)

`main.js` is an ES module. Its exports:

```js
export async function activate(ctx) { /* register things */ }
export function deactivate() { /* optional */ }
```

`ctx` (typed in `plugin-api/index.d.ts`, which is kept in this repository and is the documented surface):

- `ctx.plugin`: `{ id, version }`. `ctx.app`: `{ version, apiVersion }`.
- `ctx.React`: the app's own React, so hooks work and no plugin bundles its own.
- `ctx.ui`: a named set of the common components and `Icon`. The builder picks the set, keeps it small, and lists every member in the typings; anything not listed is not API.
- `ctx.screens.register({ name, icon, summary, component, commands? })`: the plugin's screen in the sidebar. Its app id is the plugin id (which is why a plugin id can never be a built-in app id). One per plugin: a second call is refused with an error, so a later version can allow more without breaking anyone. `commands` are `{ id, label, keys?, run }`, active only while that screen is shown, as `<pluginId>.<id>`.
- `ctx.commands.register({ id, label, run })`: a command that works on every screen, in the palette only, as `<pluginId>.<id>`, under a group named after the plugin. It has no keys.
- `ctx.settings.registerSection({ title, component })`: a block on the Settings screen, after the app's own sections.
- `ctx.data.load()` and `ctx.data.save(value)`: one JSON value per plugin, at most 1 MB, stored by main.
- `ctx.shell`: `toast`, `confirm`, `navigate`.
- `ctx.projects.list()` and `ctx.tasks.list()` with `onChange(cb)`: the same views the app's own screens read.
- `ctx.onDispose(fn)`: run at deactivation.

Rules:

- Every `register` returns a function that undoes it, and everything still registered is undone when the plugin is disabled, removed or updated. That is what makes enable and disable work without a restart.
- Activation happens after the shell has mounted, one plugin at a time, in id order, each timed. The time shows on the plugin's row. Nothing waits on a plugin before first paint.
- `useShellNav.ts` reads the app ids from the registry as it is now, not once at load. A deep link that arrives at launch and names an app id the registry does not have yet is held until every enabled plugin has activated or failed, then opened (an id still unknown opens the first screen, as today).
- `apiVersion` rises only on a breaking change; additions do not raise it.
- `window.app` is reachable from plugin code (it is the same page) but is not part of the API and may change in any release. The guide says so.
- The module is imported with a query that changes on every install, so an updated plugin loads fresh code. Code already loaded stays in memory until restart; the plugin's row says "Restart to finish removing" only if the builder finds a case that needs it.

Serving: `project-ops-app://plugins/<id>/<file>`, answered by a new function beside `serveApp` (which knows one host and one folder and stays as it is): its own root (the plugins folder), the check that this plugin may be served now (the rules under "The security rule change"), `nosniff`, the right type, `Cache-Control: no-store`, and `Access-Control-Allow-Origin` set to the page's origin (a module from another host is a cross-origin request). `shared/csp.ts` adds the host to `script-src` and `style-src`, in the dev policy too. Today `main.ts` registers the scheme's handler only when there is no dev server; in dev it must now be registered as well, answering the `plugins` host only.

**Spike first.** The first task of this part proves, in a packaged-style build and in `pnpm dev`, that the page can `import()` a module from the second host. The scheme entry probably needs `corsEnabled` (check the Electron 45 `protocol` docs). If a second host cannot work, the fallback is a reserved same-origin path (`project-ops-app://renderer/@plugins/<id>/main.js`), and the dev build then loads plugins only when started without the Vite server. The owner is told which one was built.

## Main: store, scan, install

- **Table (`006_plugins`):** `plugins` (`id` primary key, `enabled`, `source` (`folder` or `community`), `version`, `installed_at`, `last_error`, `starting` for the activation guard) and `plugin_data` (`plugin_id` primary key, `json`, `updated_at`; deleted with its plugin). Plain SQL like `news_items`, not a collection: nothing here is healed owner data.
- **What is installed is what is on disk.** `electron/features/plugins/` scans `<userData>/plugins/` at start and after every install or remove: each direct sub-folder (no symlinks, no dot-folders) with a readable manifest is a plugin; a folder with an unreadable or invalid manifest is listed as "damaged" with the reason. A folder someone copied in by hand shows up disabled. A row with no folder is deleted.
- **Pure core, thin shell,** as everywhere else: manifest heal, theme validation, the compatibility verdict, the list of file names, the staging plan and the registry parse are pure and tested; the files that import `electron` or `node:fs` stay thin.
- **Install from folder:** main opens the folder dialog (the `APP_PICK_FOLDER` stand-in works), reads the manifest, and copies only the known file names into a staging folder beside the target, then swaps it in. A plugin with the same id is replaced after a confirm, keeps its enabled state and its data, and a code plugin that was replaced is re-activated from the new files.
- **Remove:** deactivates, deletes the folder, the row and the data, after a confirm.
- **Enable and disable:** by id. Enabling a code plugin is refused while Restricted mode is on, with an owner-readable error, and otherwise asks first (see "The security rule change").
- **Open plugins folder:** `shell.openPath` on the plugins root.
- **Reset** (Settings > Data) clears both tables and puts Restricted mode back on; the folders stay and show as disabled. **Import** does not touch plugins. Import and reset do not need a new `invalidate`, because nothing here runs on a timer.

## The community list

`plugins/registry.json` in this repository:

```json
{ "version": 1, "plugins": [ {
  "id": "theme-pack", "name": "Theme pack", "author": "Alec Reimel",
  "description": "Solarized, Tokyo Night, Rosé Pine and Everforest, light and dark.",
  "version": "1.0.0", "minAppVersion": "0.13.0", "kind": "data",
  "files": [ { "name": "manifest.json", "size": 9120, "sha256": "…" } ]
} ] }
```

- One current version per plugin. The files are `plugins/<id>/<name>` on the `main` branch, so the list and the files change in one commit.
- The address is built in main from constants and the validated id and file name: `https://raw.githubusercontent.com/areimel/project-ops/main/plugins/...`. Nothing in the JSON is ever used as an address. The one allowed host is a constant (`PLUGIN_HOSTS`), checked before every request.
- Requests use `net.fetch` with `redirect: "error"`, `credentials: "omit"`, a 15 s timeout and `readCapped` (512 KB for the list; each file's own cap).
- Install: download every listed file into staging, check each size and SHA-256, check that the downloaded manifest's `id` and `version` equal the list's, then swap in. Any failure installs nothing and says why in owner-readable text.
- A listed plugin whose `kind` is `code` cannot be installed while Restricted mode is on.
- Update: a newer `version` in the list than the installed one shows "Update to 1.1.0". Only on the owner's click.
- `scripts/plugin-registry.mjs` rewrites the sizes and hashes from the files in `plugins/`; a test fails when `registry.json` and the files disagree.
- `APP_PLUGIN_FIXTURES=<dir>` (unpackaged only) reads the list and the files from a folder instead of the network, as the news fixtures do.
- A later format can add older versions per plugin; `version: 1` is there for that.

## IPC (`shared/ipc/plugins.ts`, `electron/ipc/plugins.ts`)

Every channel takes a plugin id (`v.pluginId`, the manifest pattern), a boolean, or nothing. None takes a path or an address.

- `plugins:list` gives `PluginView[]`: id, name, version, author, description, kind, enabled, source, state (`ok`, `damaged`, `needs-app`, `needs-api`), the reason text, `lastError`, the themes' names and warning counts, and whether an author link exists.
- `plugins:themes` gives the enabled plugins' valid themes with their values (the page's only way to get them).
- `plugins:state` gives `{ restricted, safeMode }`. `plugins:set-restricted` takes a boolean (off asks in main first).
- `plugins:set-enabled` (a code plugin asks in main first), `plugins:install-folder`, `plugins:remove`, `plugins:open-folder`, `plugins:open-author`.
- `plugins:data-get`, `plugins:data-set` (the value is checked to be JSON of at most 1 MB).
- `plugins:activation` (id and `start`, `ok` or `failed` with a capped message): the activation guard and the error text.
- `plugins:registry` (fetch and return the list as views with `installed` and `update` marks), `plugins:registry-install` (also the update).
- Push: `plugins:changed`. The page keeps the list and the themes in `pushStore`s (`renderer/hooks/usePlugins.ts`).

## Settings screen

Two new sections, after Appearance:

- **Features:** as described above.
- **Plugins:** the Restricted mode switch with one line on what it does (the switch follows `plugins:state`, so a declined prompt leaves it on); a safe-mode notice when that is in force; the installed list (name, version, author, a `Data only` or `Runs code` badge, the enable switch, the state or error text, contrast warnings, activation time, Remove); buttons Install from folder and Open plugins folder; and, with `community-plugins` on, Browse community plugins (a dialog with Install, Update or Installed per row) and Check for updates.
- Plugin settings sections follow the app's own.
- Common components first: the styleguide entries are read before any UI is built, and a new common component gets its entry.

## The first plugin: `plugins/theme-pack/`

- Data only: `manifest.json` and nothing else. Four themes, each with light and dark, soft and hard: 16 variants of 13 tokens.
- Palettes: Solarized (Ethan Schoonover), Tokyo Night with Tokyo Night Day (enkia), Rosé Pine with Dawn (the Rosé Pine team), Everforest (sainnhe). Each is credited in the plugin's `README.md` and in `THIRD_PARTY_NOTICES.md` with its licence; the builder checks each licence before copying values.
- Every variant passes `CONTRAST_RULES`; where a stock colour fails, it is adjusted as the built-in themes do (darker or lighter per mode) and the change is noted in the README. Soft is never higher in contrast than hard (`softBelowHard`).
- It is the worked example: `docs/guides/write-a-plugin.md` walks through it line by line, then through a small code plugin.
- The app does not ship it pre-installed. It is installed from the folder or from the community list like any other plugin. The capture and e2e seeds copy it into the profile.

## Build order, team and commits

Commits are tagged `[plugin-system-and-feature-flags]`, in the repository's style, each passing `pnpm typecheck && pnpm test`:

1. `Docs:` this spec.
2. `Shared:` the manifest, theme data, feature registry and the moved colour modules, with tests; `package.json` to `0.13.0`.
3. `Store:` and `Main:` the plugin tables, scan, install from folder, enable, remove, IPC.
4. `Theme:` theme references open up, plugin themes applied, first paint, `theme:check`; the theme pack.
5. `Shell:` and `Settings:` the feature flags, their gating in the page and in main, Settings > Features.
6. `Shell:` the contribution registry, page-code plugins and API v1, Settings > Plugins, Restricted mode, safe mode.
7. `Main:` the community list, behind `community-plugins`.
8. `Docs:` guides, `CLAUDE.md`, changelog, notices; the e2e spec and its fixture plugin.

Team: large, about 14 agents. Opus leads plan the four areas (shared and store; themes; features and shell; plugin runtime and community list); Sonnet agents build, each owning its own files; Haiku agents write guides and run checks. The shared types land first, because everything else imports them.

## Verification

- Unit tests for every pure module named above; the plugin tables on `:memory:`; the theme pack (valid manifest, every contrast rule, `registry.json` in step with the files); the settings heal for theme references and `features`; the feature rules (default, override, dependency, expiry).
- `tests/registry.test.ts` covers the registry with features off and with plugin screens.
- e2e spec `plugins`: a seeded profile with the theme pack and a fixture code plugin (`e2e/fixtures/plugins/hello/`: one screen, one command, saved data). It enables the theme pack under Restricted mode and picks a theme; shows that the code plugin cannot be enabled; turns Restricted mode off, enables it, opens its screen, runs its command; restarts and finds its data; installs from the fixture community list; starts in safe mode.
- Captures of Settings > Features, Settings > Plugins and one plugin theme, light and dark.
- Never exercised by a person, and listed under Known gaps: the community list against the live host, a plugin that hangs the page, and the real folder dialog.

## Left to the builder

- File and symbol names where this document gives none, and how files are split to stay under about 300 lines.
- The exact set of components in `ctx.ui`.
- The wording of confirms, hints and errors (sentence case, owner-readable, as elsewhere).
- Whether Settings > Plugins needs a new common component or is built from the existing ones.
- The layout of the Browse dialog.
- How the theme `<style>` element is managed (one element or a constructed sheet), provided the selectors match the built-in files.

## As built

Where the build differs from this document. The code wins.

- **Plugin host of the app scheme.** The page imports plugin code from a second host of the app scheme, `project-ops-app://plugins/<id>/main.js?v=<installedAt>` (and `styles.css` through a `<link>`), in the built app and under the dev server. The scheme needed the `corsEnabled` privilege (`APP_SCHEME_ENTRY`), and `registerAppProtocol({ devOrigin, servable })` now registers the handler in dev too, where it answers only the `plugins` host. The same-origin fallback was not needed and was not built. The CSP changed only by adding `PLUGIN_ORIGIN` to `script-src` and `style-src`; `connect-src 'none'` stands. The page builds every address with `pluginFileUrl` (`shared/csp.ts`); `PluginView.installedAt` is the stamp.
- **Restricted mode and the prompts.** Main holds Restricted mode in `meta.plugins_restricted` (on unless the value is `"0"`). Turning it off, enabling a code plugin, replacing a plugin from a folder and removing one each ask with a native message box in main (`pluginAsk.ts`; buttons `[<confirm>, "Cancel"]`, Cancel the default). A community install or update has no box of its own.
- **Consent per plugin (not in the spec).** `plugins.code_ok` is set only after the owner confirms "Let <name> run code?". Main serves a code plugin only while its row is enabled and has `code_ok`. A scan switches off an enabled plugin that is now a code plugin without it (`NOW_CODE_TEXT`). A code plugin that stays one keeps running after an update or a confirmed Replace.
- **Scan and rows.** `scanPluginsFolder` returns `{ entries, present }` or `null`. A row and its data are removed only when no valid id name is left in the plugins folder in any form; a plugin folder replaced by a symlink, or past the first 50 by name, is not listed or served but keeps its row and data. An unreadable plugins folder (`null`) leaves every row as it was; a missing folder means nothing is installed.
- **Community list.** The channels are `plugins:community` and `plugins:community-install` (the spec said `plugins:registry` and `plugins:registry-install`). It is read from `raw.githubusercontent.com` on the `main` branch, so it has never been fetched from the live site. `APP_PLUGIN_FIXTURES=<dir>` reads `<dir>/registry.json` and `<dir>/<id>/<file>`. `pnpm plugins:registry` runs `scripts/plugin-registry.mjs`.
- **Safe mode.** `--safe-mode` or `APP_SAFE_MODE=1`: no manifest is read, `plugins:list` and `plugins:themes` are `[]`, every write channel refuses except `plugins:disable-all`, which switches every enabled plugin off (no prompt, no manifest read, data and folders kept) and is the button "Switch every plugin off" in the safe-mode notice.
- **Feature flags.** `FEATURES` has five entries: `tasks`, `resources`, `news` (needs resources) and `usage` (needs resources) are stable and on; `community-plugins` is experimental and off (owner Alec Reimel, remove by 2027-06-30). "Off" hides the screen and its pieces and idles the main-side schedules (`usageScheduleHours`, `newsScheduleMinutes`); no data is touched. Ctrl/Cmd+1..9 follow the remaining screens.
- **Registry (page).** `renderer/shell/registry/appRegistry.ts` holds the store (`useApps`, `getApps`); `registryModel.ts` holds the pure rules. `APPS` no longer exists. A screen command key is dropped when it has a modifier (`+`), a shell command uses it or an earlier command of the screen took it; the plugin's row lists the dropped keys. A deep link that names an unknown app waits until activation has finished (`holdsLink`).
- **Theme code.** The colour modules moved to `shared/theme/` (`color.ts`, `contrastRules.ts`, and `tokenList.ts` renamed `tokens.ts`); `ThemeId` became `ThemeRef`; the first-paint palette travels as a second argv entry `--app-theme-tokens=` (`shared/theme/startupArg.ts`). The theme pack's manifest has neither `renderer` nor `apiVersion`. Tokyo Night's dark variants follow enkia's theme (MIT) and its light variants follow Tokyo Night Day from folke's `tokyonight.nvim` (Apache-2.0).
- **Plugin API.** Every `register` returns a function that undoes it; `ctx.screens.register` throws on a second screen; `ctx.ui` has 19 members (listed in `plugin-api/index.d.ts`). A screen's unknown icon shows `package`; unknown icon names in `ctx.ui` components show `code`. `ctx.projects` and `ctx.tasks` return the app's own views, which carry more fields than the typed `PluginProject` and `PluginTask`.
- **Activation.** The runner (`renderer/plugins/runner.ts`) starts plugins one at a time in id order after both the list and the state have loaded; load plus `activate` have 10 s and `deactivate` 10 s. `finishPluginActivation()` runs once after the first pass. In dev (React StrictMode) `activate` can run twice on the cached module.
- **Version.** `package.json` is `0.13.0`.
- **Not built.** The Node-side plugin host. The manifest's `main` field and `host.js` are reserved; `docs/guides/not-built.md` has the outline.
- **Never exercised by a person.** The native message boxes, the real folder dialog for Install from folder, a plugin that hangs the page's main thread (the 10 s limit cannot interrupt a synchronous loop), and the community list against the live host.
- **Tests.** `e2e/plugins.spec.ts` (9 tests), the fixture plugin `e2e/fixtures/plugins/hello/`, `stubMessageBoxes` and `messageBoxCount`, a `plugins` option on `seedProfile`, `launch(link, { env, args })`, and `--seed-plugins` on `scripts/capture.mjs`.
