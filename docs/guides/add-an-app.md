# Add another app (a new screen)

Project Ops has five built-in apps, `dashboard` (the home screen), `projects` (the grid), `tasks` (the kanban board), `resources` (links, usage meters and news) and `chat` (the AI assistant, shown while the `ai-chat` feature is on), plus a dev-only screen, `styleguide` (`docs/guides/styleguide.md`). An app is a folder in `renderer/apps/` plus one entry in `BASE_APPS`; the sidebar, the command palette, the native menu and the shortcut help are generated from it. Every app gets a link in the sidebar (a count badge comes from `renderer/shell/navBadges.ts`), a Go menu entry and a `Ctrl/Cmd+1..9` shortcut (`goCommands` in `shared/commands.ts`), in the order of the list the shell shows. There is no home index and no switch in the title bar: the first app (`dashboard`) is where the wordmark and `project-ops://home` go.

The list the shell shows is not a constant. `renderer/shell/registry/appRegistry.ts` is a small store: the built-in apps whose `feature` is on (`BASE_APPS`), then the screens that plugins have registered (by plugin name; they use the numbers after the built-in ones), then `DEV_APPS`. Components read it through `useApps()`; code outside React uses `getApps()`. `APPS` no longer exists. At most 20 apps are shown in all (the native menu takes no more). A screen that a plugin adds is not written like the steps below: it is `ctx.screens.register` (`docs/guides/write-a-plugin.md`), and its app id is the plugin id, which is why an app id here must never be a plugin id: `RESERVED_PLUGIN_IDS` in `shared/plugins/limits.ts` lists every built-in and dev app id, and a new app's id must be added to it.

The example id is `habits`. It must match `^[a-z][a-z0-9-]{0,31}$` and is also the prefix of command ids (`habits.new`) and CSS classes (`.habits-`).

## Files to touch

| File | What |
| --- | --- |
| `renderer/apps/habits/index.ts` | the `AppDefinition` |
| `renderer/apps/habits/HabitsApp.tsx` | the screen; default export |
| `renderer/apps/habits/habits.css` | styles, classes prefixed `habits-` |
| `renderer/apps/habits/habitsModel.ts` | pure logic |
| `tests/apps/habitsModel.test.ts` | tests for the model |
| `renderer/components/common/Icon.tsx` | one path in `PATHS` for the app icon |
| `renderer/apps/registry.ts` | one import and one array entry, in `BASE_APPS` (or `DEV_APPS`, see below) |
| `shared/plugins/limits.ts` | the id in `RESERVED_PLUGIN_IDS`, so no plugin can take it (`tests/registry.test.ts` fails when an app id is missing from it) |
| `tests/registry.test.ts` | the first test expects `BASE_APPS` ids to equal `["dashboard", "projects", "tasks", "resources", "chat"]` exactly, the second `DEV_APPS` to equal `["styleguide"]`; update the one you changed |

## Steps

1. **Definition.** Copy `renderer/apps/projects/index.ts` (or `renderer/apps/tasks/index.ts`, a second example with its own commands): `id`, `name`, `icon` (a key of `PATHS` in `Icon.tsx`), `summary`, `component: lazy(() => import("./HabitsApp"))`, optional `commands`, and optional `feature` (a `FeatureId`: the screen is left out of the registry while that feature is off; see `docs/guides/feature-flags.md`).
2. **Screen.** `HabitsApp.tsx` default-exports a component whose root is `<div className="app-root habits">`. Use `renderer/components/common/*` before writing markup. Import `./habits.css` and use only tokens.
3. **Shell hooks** from `renderer/shell/ShellContext`: `useShell()` (`toast`, `confirm`, `navigate`, `route`; `route.recordId` carries the id from `project-ops://open/habits/<recordId>`), `useTitleInfo({ count })`, `useCommandHandlers({ "habits.new": fn })` (a command without a handler does nothing and is hidden from the palette), `useNavigationGuard(message | null)` (leaving or closing asks first), `useHint()`.
4. **Commands.** See `add-a-command.md`. Ids start with `habits.`; keys and accelerators must not repeat any in the shell or the same app (`tests/registry.test.ts`). At most 30 commands per app and 20 apps.
5. **Registry.** In `renderer/apps/registry.ts` import it and append it to `BASE_APPS`, and add its id to `RESERVED_PLUGIN_IDS`. The shown list is `BASE_APPS` (with the features that are off left out), then plugin screens, then `DEV_APPS` (when `__STYLEGUIDE__` is on), and its order is the `Ctrl/Cmd+1..9` order; dev apps come last so the shortcuts of the real apps never move.
6. **Data and main work.** Records the app stores: `add-a-stored-collection.md`. Work only main can do: `add-an-ipc-channel.md`.

## Make an app dev-only

Put it in `DEV_APPS` instead of `BASE_APPS`. It then appears only when `__STYLEGUIDE__` is true (everything except `--mode release`, so `pnpm build:release` and the `dist*` scripts leave it out). To let the bundler drop its code, follow `renderer/apps/styleguide/index.ts`: wrap the dynamic import in the flag, `lazy(() => (__STYLEGUIDE__ ? import("./HabitsApp") : Promise.reject(new Error("Not in this build"))))`. `scripts/check-release.mjs` looks for the strings `StyleguideApp` and `styleguide-` in `dist-renderer`; add the new app's names to its `NEEDLES` so a leak fails the release build. Update `tests/registry.test.ts` (the `DEV_APPS` expectation).

## Checklist

- [ ] `pnpm typecheck && pnpm test` exit 0
- [ ] `pnpm dev`: the app opens from the palette (`Ctrl/Cmd+K`) and from `project-ops://open/habits`
- [ ] empty, loading and error states are drawn
- [ ] works in light and dark (Settings > Appearance)
