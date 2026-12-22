# Write a plugin

A plugin adds something to Project Ops without a new app release. This guide covers what a plugin is, the theme pack (a plugin that is only data), a small plugin that runs code, how Restricted mode and safe mode treat both, and how to put one on the community list. The code is the source of truth: `shared/plugins/` (the manifest and the limits), `electron/features/plugins/` (scan, install, serving), `renderer/plugins/` (the runner and the `ctx` object) and `plugin-api/index.d.ts` (the typed `ctx`).

Terms. A **plugin** is one folder. A **data-only plugin** has no code entry, so it runs nothing (the theme pack is one). A **code plugin** names a `renderer` entry, a JavaScript file that runs in the app's page. A **contribution** is one thing a plugin adds: a theme, a screen, a command or a settings section. **Restricted mode** keeps every code plugin from running. **Safe mode** starts the app with every plugin off for one run.

## What a plugin is

A plugin is a folder in the plugins folder, and the folder name is the plugin's `id`. Three file names are ever read; anything else in the folder is ignored and never copied:

| File | Limit | Read when |
| --- | --- | --- |
| `manifest.json` | 256 KB | always (required) |
| `main.js` | 2 MB | the manifest has `renderer` |
| `styles.css` | 512 KB | the plugin is a code plugin (optional) |

`host.js` and the manifest's `main` field are reserved for a later Node-side host (`docs/guides/not-built.md`). They have no effect now; a plugin with a `main` field shows the note "Its background part needs a later version of Project Ops" and the rest of it works.

The plugins folder is `plugins` inside the app's data folder. Settings > Plugins > Open plugins folder opens it (and creates it when it is missing). A folder put there by hand is found at the next start of the app (the folder is scanned at start and after every install, removal or reset, not while the app runs) and appears switched off. Settings > Plugins > Install from folder copies a folder in for you: it reads the manifest, then copies only the files listed above (`manifest.json`, and for a code plugin `main.js` and, when present, `styles.css`).

Rules the scan applies to the plugins folder:

- A folder is a plugin only when its name matches the id rule (below). Folders that start with a dot, folders with other names and symlinks are skipped, and symlinks are never followed.
- At most 50 plugins are listed; folders beyond the first 50 by name are not listed, not served and offer no themes, but their rows and saved data stay.
- A folder whose `manifest.json` is missing, too large, not a regular file, not valid JSON or invalid is listed as damaged with the reason, and cannot be switched on.
- A plugin loses its row and its saved data at the next scan only when nothing with its name is left in the plugins folder. A folder replaced by a symlink is not listed (symlinks are never followed) but keeps its row and data. A plugins folder that exists but cannot be read leaves every row and its data as it was, and a missing plugins folder means nothing is installed.

## The manifest

Every field, with its rule. An invalid required field makes the plugin damaged; an invalid optional field is dropped. Unknown keys are ignored, so a plugin written for a newer app still loads in an older one.

| Field | Rule |
| --- | --- |
| `manifestVersion` | Required. A whole number, 1 or more. The app reads `1`; a higher number shows "Made for a newer version of Project Ops." and the plugin cannot be switched on. |
| `id` | Required. `^[a-z][a-z0-9-]{1,31}$`, equal to the folder name, and not one of `shell`, `go`, `settings`, `home`, `app`, `plugins`, `features`, `dashboard`, `projects`, `tasks`, `resources`, `styleguide` (`RESERVED_PLUGIN_IDS`). The id is also the screen's app id, the prefix of its command ids and, by convention, of its CSS classes. |
| `name` | Required. Plain text, 1 to 60 characters (longer is cut, line breaks become spaces). |
| `version` | Required. `x.y.z`, digits only (`isVersion`). |
| `minAppVersion` | Required. `x.y.z`. Above the running app it shows "Needs Project Ops x.y.z or later." and the plugin cannot be switched on. |
| `description` | Optional. At most 300 characters. |
| `author` | Optional. At most 80 characters. |
| `authorUrl` | Optional. An https address, at most 2048 characters, no credentials. The author's name in Settings > Plugins becomes a link; main opens it by plugin id. |
| `apiVersion` | A whole number, 1 or more. Required when `renderer` is set. The app supports `1`; a higher number shows "Needs a newer version of Project Ops (plugin API n)." |
| `renderer` | Optional. Exactly `"main.js"`. Its presence is what makes the plugin a code plugin. |
| `main` | Reserved. Any value; see above. |
| `contributes` | An object. `themes` is the only key the app reads (at most 12 themes; a repeated theme id keeps the first). |

`apiVersion` rises only on a breaking change to `ctx`; additions do not raise it. It is `1` now (`PLUGIN_API_VERSION`).

## A data-only plugin: the theme pack

`plugins/theme-pack/` in this repository is the worked example: `manifest.json` and a `README.md`, no code, four themes (Solarized, Tokyo Night, Rosé Pine and Everforest), each with light and dark and each of those with soft and hard. The head of its manifest (the variants are shortened here):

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
  "contributes": {
    "themes": [ { "id": "solarized", "name": "Solarized", "variants": { "light": { "hard": { }, "soft": { } }, "dark": { "hard": { }, "soft": { } } } } ]
  }
}
```

It has no `renderer` and no `apiVersion`, so it is data only.

A theme in `contributes.themes`:

- `id`: `^[a-z][a-z0-9-]{0,31}$`. `name`: 1 to 60 characters. A theme with no valid id or name is dropped.
- `variants`: `light` and `dark`, each holding `hard` and `soft`. A variant is exactly the 13 base tokens, each `#rrggbb` (upper or lower case; stored lower case):

  `bg`, `surface`, `surface-raised`, `text`, `text-muted`, `line`, `accent`, `accent-text`, `accent-ink`, `danger`, `danger-ink`, `danger-text`, `success`.

  What each is for, and how to pick it, is in `docs/guides/add-a-theme.md` (Colour roles). A variant with a missing token or a value that is not `#rrggbb` is dropped, not the whole theme. A theme needs at least one valid variant.
- A mode may be missing: a dark-only theme is offered only in the Dark theme dropdown. Inside a mode, a missing `soft` uses `hard` and the other way round. Soft and hard never stand in for each other across modes.
- Nothing else can enter a theme. The page turns each variant into one CSS rule with the same selectors the built-in themes use (`[data-theme][data-mode][data-contrast]`), and only validated ids and `#rrggbb` values are written into it. A data-only plugin never runs code or loads a stylesheet.

In the settings a plugin theme is named `<pluginId>.<themeId>` (`theme-pack.solarized`). Built-in themes keep their bare ids (`kojima`). Settings > Appearance lists plugin themes after the built-in ones, by name. If the plugin is later removed, switched off or skipped by safe mode, the app shows its default theme and keeps the stored choice, so it comes back with the plugin; until then the dropdown shows "<name> (not installed)".

Contrast. Main runs the app's contrast rules (`CONTRAST_RULES`, the same list as `docs/guides/add-a-theme.md`) on every variant you wrote. A failing variant is still usable; its plugin's row shows "N contrast warnings". Check before you publish:

```bash
pnpm theme:check plugins/theme-pack
```

The argument is a plugin folder (it has a slash, or it is a folder in the current directory that holds `manifest.json` and is not a built-in theme id). The report lists every rule for every variant, and the run ends with `<folder>: N checks, M failed` and exits 1 if any failed. The theme pack passes every rule (a test checks it).

To try a theme plugin: Settings > Plugins > Install from folder, pick the folder, switch the plugin on (a data-only plugin needs no prompt and works with Restricted mode on), then choose the theme in Settings > Appearance.

## Restricted mode and safe mode

Restricted mode is on by default. While it is on, data-only plugins work and no code plugin is served or run. Main holds the setting (`meta.plugins_restricted`); it is not in the settings file, so neither the page nor an import can change it.

- Turning Restricted mode off (Settings > Plugins) makes main show a native message box; only its "Turn off" button changes the value.
- Switching a code plugin on makes main show a second native message box ("Let <name> run code?") naming the plugin. While Restricted mode is on, the switch is disabled and main refuses the request. Only after the owner confirms that box does main record the consent for that plugin (`code_ok` in its row), and main serves a code plugin's files only while the plugin is switched on and has that consent.
- A plugin that was data only when you switched it on and later gains a `renderer` (an update, a Replace, or an edited folder) has no consent. At the next scan it is switched off with "This plugin now includes code, so it was switched off. Switch it on again to let it run." A code plugin that stays a code plugin keeps running after an update, with no new prompt: clicking Update or confirming Replace is the owner's decision.
- Turning Restricted mode on again stops every code plugin; their rows stay switched on and say "Restricted mode is on, so this plugin does not run."
- Replacing an installed plugin from a folder asks first ("Replace <name> <old> with <name> <new>?"). Its switched-on state and saved data are kept. Removing a plugin asks first and deletes its folder and its saved data.
- Reset (Settings > Data) puts Restricted mode back on and empties the plugin rows and data. The plugin folders stay and show as switched off.

Safe mode starts the app with every plugin off for that run, themes included (the default theme shows; the stored choice is kept). Start it with `--safe-mode` on the command line or `APP_SAFE_MODE=1` in the environment; it works in a packaged build. In safe mode main reads no manifest, the plugin lists are empty, and every write refuses except one: Settings > Plugins says so and offers "Switch every plugin off", which switches off every plugin that is on (saved data and folders stay). Then restart without safe mode and switch plugins on again one by one. Use it when a plugin keeps the app from starting.

Activation guard. Before the page loads a code plugin, main marks it as starting; the page clears the mark when `activate` has finished. A mark still there at the next start means the last run died while that plugin was starting, and the plugin is switched off with "This plugin did not finish starting last time, so it was switched off."

## A code plugin

A code plugin adds `renderer` and `apiVersion` to the manifest and a `main.js`. The file is one ES module that exports `activate(ctx)` and, optionally, `deactivate()`:

```js
export async function activate(ctx) { /* register things */ }
export function deactivate() { /* optional */ }
```

`main.js` must be a single file with no `import` lines: main serves only `main.js` and `styles.css` from the plugin folder (any other path is a 404), and the page's Content-Security-Policy allows scripts from the app and the plugin host only. If you use a bundler, give it one output file.

Types. `plugin-api/index.d.ts` describes `ctx`. Copy it next to your plugin and point your editor at it with a JSDoc line such as `/** @param {import("./index").PluginContext} ctx */`; it imports types from `react`, so your editor needs `@types/react`.

### A complete example

A plugin `tally`: a screen with a counter, a key that adds to it, a command that resets it from anywhere, a settings block that picks the step, and a saved value. It is plain JavaScript with `ctx.React.createElement`: no JSX, no imports, no build step.

`manifest.json`:

```json
{
  "manifestVersion": 1,
  "id": "tally",
  "name": "Tally",
  "version": "1.0.0",
  "minAppVersion": "0.13.0",
  "apiVersion": 1,
  "renderer": "main.js",
  "author": "You",
  "description": "A counter with a key to add to it."
}
```

`main.js`:

```js
export async function activate(ctx) {
  const h = ctx.React.createElement;
  const { useEffect, useState } = ctx.React;
  const { Button, Card, CardBody, Field, SectionHead, Switch } = ctx.ui;

  // The saved value is one JSON object. load() gives null the first time.
  let saved = (await ctx.data.load()) ?? { count: 0, step: 1 };
  const listeners = new Set();

  async function change(patch) {
    saved = { ...saved, ...patch };
    listeners.forEach((fn) => fn(saved));
    await ctx.data.save(saved);
  }
  const add = () => change({ count: saved.count + saved.step });
  const reset = () => { change({ count: 0 }); ctx.shell.toast("info", "Tally reset"); };

  // A hook that follows the saved value, so the screen and the settings block agree.
  function useSaved() {
    const [value, setValue] = useState(saved);
    useEffect(() => {
      listeners.add(setValue);
      return () => listeners.delete(setValue);
    }, []);
    return value;
  }

  function Screen() {
    const { count, step } = useSaved();
    return h("div", { className: "tally" },
      h(SectionHead, { title: "Tally" }),
      h(Card, null,
        h(CardBody, null,
          h("p", { className: "tally-count" }, String(count)),
          h(Button, { variant: "primary", icon: "plus", onClick: add }, `Add ${step}`),
          h(Button, { variant: "quiet", onClick: reset }, "Reset"))));
  }

  function Settings() {
    const { step } = useSaved();
    return h(Field, { label: "Count by two", hint: "Each add counts 2 instead of 1." },
      h(Switch, { label: "Count by two", checked: step === 2, onChange: (on) => change({ step: on ? 2 : 1 }) }));
  }

  // One screen per plugin. Its command is active only while this screen is shown, and its key is a plain key.
  ctx.screens.register({
    name: "Tally",
    icon: "notes",
    summary: "A counter with a key to add to it",
    component: Screen,
    commands: [{ id: "add", label: "Add to the tally", keys: ["a"], run: add }],
  });

  // A command for the palette on every screen, with no key.
  ctx.commands.register({ id: "reset", label: "Reset the tally", run: reset });

  // A page of its own in Settings, under Plugin settings.
  ctx.settings.registerSection({ title: "Tally", component: Settings });

  // Runs when the plugin is switched off, removed or updated.
  ctx.onDispose(() => listeners.clear());
}
```

`styles.css` (optional; use tokens, and start every class with the plugin id):

```css
.tally { padding: var(--sp-5); }
.tally-count { font-size: var(--fs-3xl); font-family: var(--font-mono); }
```

Install it with Settings > Plugins > Install from folder. The plugin appears switched off. Turn Restricted mode off, switch Tally on (both ask in a native box), and Tally shows in the sidebar. The key `a` adds while its screen is shown; "Reset the tally" is in the command palette (`Ctrl/Cmd+K`) on every screen.

### Every `ctx` member and its rule

`ctx` is frozen. After the plugin has been stopped, every call on it does nothing (a listing answers `[]` and a confirm answers `false`), so a late timer cannot register anything.

| Member | What it does and the rules |
| --- | --- |
| `ctx.plugin` | `{ id, version }` of this plugin, from its manifest. |
| `ctx.app` | `{ version, apiVersion }`: the running app's version and the plugin API version it supports. |
| `ctx.React` | The app's own React. Use its hooks and `createElement`; never bundle another copy, because hooks from a second copy do not work. |
| `ctx.ui` | The common components below. Anything not listed is not API. |
| `ctx.screens.register(screen)` | Adds the plugin's screen to the sidebar. `screen` is `{ name, icon, summary, component, commands? }`. One screen per plugin: a second call throws. Its app id is the plugin id, so `project-ops://open/<pluginId>` opens it. `name` and `summary` are 1 to 60 characters; `component` is a component; an `icon` that is not a Pixelarticons name the app has shows the `package` icon. Plugin screens follow the built-in ones in the sidebar, by plugin name, and take the next `Ctrl/Cmd+1..9` numbers. The app has room for 20 screens in all. Returns a function that removes the screen. |
| screen `commands` | `{ id, label, keys?, run }`, at most 30. The command id becomes `<pluginId>.<id>` and must use letters, digits and dashes; a repeated id throws. A command is active only while the screen is shown, appears in the palette under the plugin's name and is not in the native menu. `keys` are plain single keys. A key is dropped, and the plugin's row says so ("The key w is used by the app, so it was left off."), when it has a modifier (`Shift+E`), when a shell command already uses it (`?`), or when the screen's earlier command took it. |
| `ctx.commands.register(command)` | A command for the palette on every screen: `{ id, label, run }`, id `<pluginId>.<id>`, label 1 to 60 characters, grouped under the plugin's name. It has no keys and no menu item. At most 30 per plugin; a repeated id throws. Returns a function that removes it. |
| `ctx.settings.registerSection(section)` | A page of its own in Settings, under Plugin settings: `{ title, component }`, the title 1 to 60 characters. Returns a function that removes it. |
| `ctx.data.load()`, `ctx.data.save(value)` | One JSON value for the plugin, stored by main. `load()` gives `null` when nothing is saved. `save` refuses a value that is not JSON or that is over 1 MB. The value is kept while the plugin is switched off or replaced, is deleted with the plugin, is not in the export file, and is cleared by Reset. |
| `ctx.shell.toast(kind, message)` | A toast. `kind` is `info`, `success` or `error` (anything else is `info`); the message is cut to 300 characters. |
| `ctx.shell.confirm(options)` | The app's confirm dialog: `{ title, body?, confirmLabel, danger? }`. Resolves to `true` when the owner confirms. |
| `ctx.shell.navigate(to)` | `"home"`, `"settings"` or `{ app, record? }`. Resolves to `true` when it asked the shell to go; an app id the shell does not have opens the first screen. |
| `ctx.projects`, `ctx.tasks` | `list()` resolves to the app's current list, cut down to the fields of `PluginProject` and `PluginTask` (copies: changing them changes nothing in the app); `onChange(cb)` calls `cb(newList)` after every change and returns a function that stops listening. The typed fields are `PluginProject` and `PluginTask` in `index.d.ts`. A callback that throws is logged and does not stop the others. |
| `ctx.ai` | The owner's model. See [Ask a model](#ask-a-model-ctxai). |
| `ctx.onDispose(fn)` | Runs `fn` when the plugin is switched off, removed or updated. Everything the plugin registered through `ctx` is undone in the same pass, last registered first; `deactivate` runs before all of it. A throw in one function is logged and the rest still run. Returns a function that cancels it. |

`ctx.ui` members: `Button`, `IconButton`, `Icon`, `Badge`, `Card`, `CardHeader`, `CardBody`, `CardFooter`, `EmptyState`, `Field`, `TextField`, `TextArea`, `Switch`, `Checkbox`, `Dropdown`, `SectionHead`, `Toolbar`, `Spinner`, and `iconNames`, the list of every icon name an `icon` prop accepts. An icon name that is not in `iconNames` shows the `code` icon in these components. The props are typed in `index.d.ts`.

### Ask a model: `ctx.ai`

`ctx.ai` sends a prompt to the model the owner set up in Settings > AI. It was added in Project Ops 0.14.0 without a new `apiVersion`, so a plugin that needs it sets `minAppVersion` to `"0.14.0"`, and a plugin that can do without it checks that `ctx.ai` exists.

| Call | What it does |
| --- | --- |
| `ctx.ai.available()` | Resolves to `true` when AI is switched on in Settings > Features and a profile is set up for plugins. |
| `ctx.ai.profiles()` | Resolves to the owner's profiles as `{ id, name, model }`. |
| `ctx.ai.generate(options)` | Resolves to one answer. `options` is `{ prompt, system?, profile?, maxOutputTokens? }`; `profile` is an id from `profiles()`. Without it, the profile the owner gave the Plugins job is used. |
| `ctx.ai.stream(options, onText)` | Calls `onText` with each new piece of the answer and returns `{ done, stop }`. `done` resolves to the whole text, or to what had arrived when `stop()` was called, and rejects on a failure. |

A command that summarises the open tasks:

```js
export function activate(ctx) {
  async function summarise() {
    if (!ctx.ai || !(await ctx.ai.available())) return ctx.shell.toast("info", "Set up AI in Settings > AI first.");
    const open = (await ctx.tasks.list()).filter((t) => t.status !== "done");
    const answer = await ctx.ai.generate({
      system: "Summarise these tasks in two sentences.",
      prompt: open.map((t) => `- ${t.title} (${t.priority}, due ${t.due ?? "no date"})`).join("\n") || "No open tasks.",
    });
    ctx.shell.toast("success", answer);
  }
  ctx.commands.register({ id: "summary", label: "Summarise open tasks", run: () => {
    summarise().catch((e) => ctx.shell.toast("error", e.message));
  } });
}
```

What to know before you use it:

- Every `generate` and `stream` sends its prompt and `system` text to the owner's provider, which may be a hosted service that charges for it. Send only what the job needs, and say in your plugin's description or screen what you send. The example sends each open task's title, priority and due date, and no notes.
- The owner's profile and key are used. A plugin never sees the key or the server's address.
- There is no AI permission for each plugin. A code plugin already has the page's full trust, so switching it on allows this too.
- Limits: a prompt of at most 200,000 characters (`system` 20,000), 2 streams at once per plugin (a third one's `done` rejects), and 3 model calls at once across the app, so a call can wait for its turn.
- A running stream is stopped when the plugin is switched off, removed or updated. A `generate` call that is under way cannot be cancelled.
- Errors are readable sentences (AI switched off, no profile, the provider's failure): catch them and show them.

### How a code plugin runs

- Nothing waits on a plugin before the first paint. Plugins start after the shell has mounted, one at a time in id order. The row in Settings > Plugins shows "Started in n ms".
- The page imports `main.js` from `project-ops-app://plugins/<id>/main.js?v=<installedAt>` and adds `styles.css` as a stylesheet. The number changes on every install and update, so an updated plugin loads fresh code (the old module stays in memory until the app restarts). Main serves a plugin file only for a plugin that is switched on, is a code plugin and is compatible, and only while Restricted mode and safe mode are off.
- Loading and `activate` together have 10 seconds (`deactivate` has 10 more). A plugin that throws, rejects or is too slow is stopped, switched off, and its row shows the error. A plugin that hangs the page in a synchronous loop cannot be stopped by this limit.
- A screen or settings component that throws while it draws is caught by an error boundary of its own: the area shows "<name> stopped working" with a Reload button, the error is written to the log and the rest of the app is not affected. A command whose `run` throws shows an error toast.
- Switching a plugin off, removing it, replacing it or turning Restricted mode on stops it without a restart: `deactivate`, then everything registered is undone.
- In `pnpm dev` (React StrictMode) `activate` can run twice on the loaded module. A packaged build runs it once.

### What a plugin cannot do

- It has no network. The page's `connect-src` is `'none'`, so `fetch`, `XMLHttpRequest` and `WebSocket` fail, and images load only from the app and `data:`.
- It has no file access of its own. The Node-side host that would give that is not built (`docs/guides/not-built.md`).
- `window.app` is reachable from plugin code, because plugin code runs in the app's page, but it is not API. Its channels can change in any release. Use `ctx`.

A code plugin runs with the page's full trust. It can call every channel the app can and read every view the app can, so it can read project names, task text, site notes and settings, and change data. Main still never gives the page a real path or a token. Through those channels it can also make main request an address it picks and open links in your browser, so the page having no network is not a guard against a plugin you do not trust. Switch on only code you trust.

## Share it on the community list

The community list is `plugins/registry.json` in this repository, read from the `main` branch on `raw.githubusercontent.com` only. A pull request is the review. The community list is behind the experimental feature `community-plugins` (Settings > Features, off by default), so the Browse button is hidden until it is on.

1. Add the folder `plugins/<id>/` with `manifest.json` (and `main.js` and `styles.css` for a code plugin). Nothing else in it is listed or downloaded.
2. Run `pnpm plugins:registry` (it runs `node scripts/plugin-registry.mjs`). It writes the entry for every folder: `id`, `name`, `author`, `description`, `version` and `minAppVersion` copied from the manifest, `kind` (`data` or `code`) and, for each file, its `size` and `sha256`. `pnpm plugins:registry --check` writes nothing and exits 1 when the file is out of date.
3. Run `pnpm test`. `tests/plugins/registryFiles.test.ts` fails when the list and the files disagree, when a manifest does not heal, or when a folder has no entry.
4. Raise `version` in the manifest for every change and run the script again. The list holds one current version per plugin. An installed copy shows "Update to <version>" when the list has a newer one; nothing updates by itself.

The app builds each file's address from fixed parts and the validated id and file name, never from the JSON. It checks each file's size and SHA-256 and that the downloaded manifest's `id`, `version` and kind equal the list's; a mismatch installs nothing. A code plugin cannot be installed from the list while Restricted mode is on, and still asks before it is switched on.

The list has not yet been read from the live site (this work is not on `main`). Tests and the e2e spec read it from a folder through `APP_PLUGIN_FIXTURES=<dir>`, which works only in an unpackaged build.

## Checklist

- [ ] The folder name equals the manifest `id`, and the id is not reserved.
- [ ] A data-only plugin: `pnpm theme:check <folder>` ends with `0 failed`.
- [ ] A code plugin: a single `main.js` with no `import`, `renderer` and `apiVersion` in the manifest, and `activate` registers what it adds through `ctx` only.
- [ ] It installs, switches on and off, and is removed without a restart.
- [ ] It works in light and dark and with the themes in the theme pack.
- [ ] For the community list: `pnpm plugins:registry` run, `pnpm test` passes.
