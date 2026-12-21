# Not built

These are outlines of what each missing feature takes, written from reading this codebase and general knowledge of Electron. None of it has been built or tested here. Treat each as a starting point to check, not as instructions.

## Multiple windows

Today there is one window: `window.ts` keeps a single `win`, `getWindow()` returns it, `emit()` sends to it, `handle()` accepts calls only from its top frame, and window state, the close guard and `app:ready` are single values. Multiple windows means a registry of windows, `emit` and the sender check working per window, a guard and saved bounds per window, and the single-instance rule deciding which window a deep link goes to. Gotcha: every module that calls `getWindow()` (the folder dialogs and `addFolder` in `features/projects.ts`, export and import in `store/dataTransfer.ts`, deep links, `emit`) must say which window it means.

## Translations (i18n)

All copy is English, written inline. Moving it out means a message catalogue per language, a lookup in the page (a library such as i18next or a small `t()` of your own) and a language setting in `shared/settings.ts`. Gotcha: some strings live in main (native menu labels from `shared/commands.ts`, dialog titles, tray, notifications, error messages from `handle`), so main needs the catalogue too, and the menu must rebuild when the language changes. Helpers that build words or units (`renderer/utils/format.ts`, `relativeTime` in `renderer/apps/projects/projectsModel.ts`, `scanMessage` in `cardModel.ts`) will need the locale too, and so will the Kojima mono labels, which are upper-cased by CSS.

## Code signing

An unsigned app triggers warnings (Windows SmartScreen, macOS Gatekeeper, which blocks unsigned downloads outright on current macOS). Signing needs a certificate: an Apple Developer ID plus notarisation for macOS, a code-signing certificate for Windows. electron-builder reads them from environment variables (for example `CSC_LINK` and `CSC_KEY_PASSWORD`) and has `mac` notarisation settings. Gotcha: keep certificates and passwords in CI secrets, never in the repository, and sign on the matching platform (a Mac build can only be made and notarised on a Mac or a macOS CI runner). Linux `.deb` files are normally not signed individually; apt repositories are signed instead.

## The Node-side plugin host

Plugins today run only in the page: a code plugin's `main.js` is loaded into the app's page, with no network (`connect-src 'none'`) and no file access of its own (`docs/guides/write-a-plugin.md`). A plugin that needs to read files, run a program or call a web service needs code in the main process side, which is not built. What exists for it: the manifest's `main` field and the file name `host.js` are reserved (`PLUGIN_FILES` has no entry for `host.js`, the scan never reads it and install never copies it), and a plugin whose manifest has `main` shows "Its background part needs a later version of Project Ops" in Settings > Plugins while the rest of it works.

An outline of what it takes:

- **A process per plugin.** Running plugin code inside the main process would give it everything main has (the database, the tokens, every handler). A utility process (`utilityProcess.fork`) per plugin, started when the plugin is switched on and killed when it is switched off, removed or replaced, keeps a crash or a loop of one plugin from stopping the app. It would need its own entry in the real shutdown path in `main.ts`, as `shutdownUsage` and `shutdownNews` have, and a time limit on start like the page's 10 seconds.
- **Its own IPC broker.** The plugin would talk to main over a `MessagePort` that main creates for it, not over `ipcMain`, and main would answer through a broker with a small fixed set of calls, each checked like a `handle` (`electron/ipc/validate.ts`). The page-side `ctx` would get a way to call into the plugin's process.
- **Declared permissions.** The manifest would list what the plugin may do (read or write a named folder, reach named hosts), and the broker would refuse the rest. A file permission would need the same checks as the bounded reads in `electron/features/smallFile.ts` (no symlinks, a byte cap) and a folder chosen by the owner in a dialog, never a path the plugin supplies. A network permission would reuse the shape of `newsGuard.ts` and `newsFetch.ts`: https only, an allowlist of hosts, public addresses, a timeout and a body cap.
- **The security model changes.** Today `CLAUDE.md` says a code plugin runs with the page's full trust, but the page still has no network and no real paths. A host would give plugin code files and a network, so the owner's prompt for switching a plugin on would have to list the permissions it asks for, and the "Not closed" list under Security model would grow. Node's `node:vm` is not a sandbox; the process boundary and the broker are the guard.
- **Gotchas.** The utility process in a packaged build reads files from `app.asar`, so a plugin's `host.js` must come from the plugins folder, which is outside it. Updates and removal must stop the process before the folder is swapped. Reset and import must stop every host. The community list would need a `kind` for it, and the list's review would matter more.
