# Seamless app window: design

Date: 2026-12-08. Status: approved.

## Context

The window today has the OS frame and title bar, and under it the native File/Edit/View/Go/<app>/Window/Help menu bar, then the app's own 44 px header (`renderer/shell/TitleBar.tsx`). That's three stacked bars, and two of them aren't themed. For public demos the owner wants one bar: the app's header turns into the window's title bar, with themed minimize/maximize/close buttons, and the old menu bar's contents move into a menu button next to Settings.

Owner decisions: **own themed window buttons** (frameless window), **the menu holds everything the old bar did** (File, Edit, View, Go, the active app, Window, Help), **the header keeps its layout** and the new pieces go on the right, **dev items (Reload, Force reload, DevTools) appear in the menu in dev builds only**.

Approaches considered: (1) frameless + own buttons: picked, because the buttons follow the theme completely; (2) `titleBarOverlay`: OS-drawn buttons where only the colours follow the theme; (3) keep the frame and just hide the menu bar, which doesn't give the one-bar look.

## Design

### Visual direction (frontend-design pass)
The brief fixes the look: it has to stay inside the existing token system (Kojima and the four other themes, DM Sans, IBM Plex Mono labels, Black Ops One wordmark, 2 px radii, the accent). The one bold element is the **close button**: on hover and press it fills edge to edge with `--danger` and an `--danger-ink` glyph. Everything else stays quiet.

```
┌───────────────────────────────────────────────────────────────────────────────────────────┐
│ PROJECT OPS.│ DASHBOARD  PROJECTS  TASKS     [⌕ Search commands ⌃K] [☾] [≡] [⚙] │ ─  ▢  ✕ │
└───────────────────────────────────────────────────────────────────────────────────────────┘
   wordmark     app switch (unchanged)            existing actions + new Menu  divider  window
   (empty header space = drag area; double-click maximizes)                              46×44 each
```

- **Window buttons**: 46 px wide, the header's full 44 px high, square, flush with the right edge, after a 1 px `--line` divider. Glyphs are 1.5 px strokes from `Icon` (new `minimize`, `maximize`, `restore`; `close` exists). Hover `--hover`; close hover `--danger`/`--danger-ink`. The maximize glyph turns into restore while maximized. Hidden in fullscreen and on macOS.
- **Unfocused window**: the wordmark's accent stop and the window glyphs go `--text-muted` (`data-window-focused="false"` on the shell). It's a small thing, but that's what makes a custom title bar feel native.
- **Menu button** (`menu` icon, label "Menu", tooltip from the command table), between Appearance and Settings. It opens a panel on `--surface-raised` with a `--line` border, 2 px radius, about 18 rem wide, with a scrollable max height. The **sections** are the old menu's headings (File, Edit, View, Go, <active app>, Window, Help, plus Developer in dev builds), shown in the existing mono label look in `--text-muted` and separated by `--line` rules. Each **item** has a sentence-case label on the left and its shortcut on the right as a `Kbd` from `hint`/`keyFor` (never hard-coded). The item under the keyboard or pointer gets `--hover` and the `--select-bar` accent bar. Disabled items (an app command that's inactive right now) are muted and skipped by the arrow keys. The panel appears without animation (motion only in answer to an action, and `prefers-reduced-motion` is respected anyway).
- **macOS**: `titleBarStyle: "hiddenInset"` keeps the native traffic lights inside our header (`trafficLightPosition` centred in 44 px). The header gets left padding (`data-platform="darwin"`), and the in-app window buttons are not shown. Untested, like the other mac paths.

### One menu model, two renderers (DRY)
New pure **`shared/menuModel.ts`**: `menuSections(env: {mac, dev, context})` returns `{ label, items: MenuEntry[] }[]`, where an entry is
`{kind:"command", spec}` | `{kind:"action", action: WindowAction, label, accelerator?}` | `{kind:"link", key: LinkKey, label}` | `{kind:"about"}`, with separators kept as `{kind:"separator"}`.
The section logic moves out of `electron/menuTemplate.ts`'s `buildTemplate`, which then just maps entries to Electron items (actions map to the native `role`, so accelerators like Ctrl+C and Ctrl+Shift+I stay native). The in-page menu maps the same entries to clicks. Native menu: still set (`Menu.setApplicationMenu`), because its accelerators drive Ctrl+K, Ctrl+1..3, F11 and the rest; frameless Linux and Windows windows simply don't draw it.

New pure **`shared/windowActions.ts`**: `WINDOW_ACTIONS = ["minimize","toggle-maximize","close","quit","undo","redo","cut","copy","paste","select-all","reload","force-reload","toggle-devtools"]`, `DEV_ACTIONS` (the last three), labels and native roles.

### Main
- `electron/window.ts`: `frame: false` (Linux/Windows); mac `titleBarStyle: "hiddenInset"` + `trafficLightPosition`. Emits `window:state-changed` with `{maximized, fullscreen, focused}` on maximize, unmaximize, enter/leave-full-screen, focus and blur. New `windowState()` and `runWindowAction(action)`: `close` → `w.close()` (goes through the close guard and close-to-tray as today), `quit` → `app.quit()` (`handleBeforeQuit` guard), edit actions → `webContents.undo()` and so on, dev actions are refused when `app.isPackaged`.
- IPC (`shared/ipc/app.ts`, `electron/ipc/app.ts`): `window:action` (`invoke<[WindowAction], void>`, validated with `v.oneOf(WINDOW_ACTIONS)`), `window:state` (`invoke<[], WindowState>`), `window:state-changed` (event). These take a key from a fixed table, so they fit the IPC rules (no path, URL or command).

### Renderer
- **Common `MenuButton`** (`renderer/components/common/MenuButton.tsx`, pure keyboard logic in `menuButtonModel.ts`): an icon trigger, `role="menu"` with grouped `menuitem`s, arrows/Home/End skip disabled items, Enter/Space runs, Escape/Tab/outside click close (`useDismiss`), focus goes back to the trigger. It **remembers the element focused before it opened** and refocuses it before running an item, so Edit > Paste lands in the text field. It reuses `Icon`, `Kbd` and `useDismiss`. Styles go in `renderer/styles/overlays.css` (tokens only). It gets a styleguide entry `entries/components/MenuButton.tsx` (required by `styleguideCoverage.test.ts`).
- **`renderer/hooks/useWindowState.ts`**: invoke `window:state` once, then `useAppEvent("window:state-changed")`.
- **`renderer/shell/WindowControls.tsx`**: the three buttons (`IconButton`-style but square; `window:action` via `fire`). Returns null on darwin or in fullscreen.
- **`renderer/shell/AppMenu.tsx`**: `menuSections(...)` with the active app's commands mapped to MenuButton groups. Commands run through `registry.run`, actions through `window:action`, links through `links:open`, and About opens Settings (the About section).
- **`TitleBar.tsx`**: adds `<AppMenu/>` before the settings button, then the divider and `<WindowControls/>`. **`shell.css`**: `.titlebar { -webkit-app-region: drag; user-select: none }`, and every button, input, nav item and popover/menu panel inside is `no-drag`; padding-right 0 so the window buttons sit flush; the mac inset; the unfocused rules. The narrow-width rule (≤760 px) keeps the window buttons.
- Icons: add `minimize`, `maximize`, `restore`, `menu` to `renderer/components/common/Icon.tsx`.
- New command `shell.menu` ("Open menu", group View, `menu: false`, palette and tooltip only, no key) so the tooltip comes from `hint()`. It's my call; drop it if it feels redundant.

### Non-goals
- No change to the app switch, the palette, the Appearance popover or the footer.
- No custom resize handles: edge resizing is left to Electron/Chromium.

### Risks (to check by hand; captures run in Xephyr/X11)
- On GNOME **Wayland**, does a frameless window still resize from its edges, get a shadow, and maximize on a header double-click? If double-click doesn't work natively, add an `onDoubleClick` on the empty header area → `toggle-maximize`.
- Native menu accelerators with the menu bar not drawn: the plan verifies Ctrl+K in a capture. If they don't fire, the fallback is for the page to handle `accelerator` chords in `useShortcuts`.

## As built

Where the build differs from the design above:

- No `shell.menu` command. A shell command needs a key (the command table's rule), and the menu button only needs a tooltip, so its tooltip is the plain label "Menu".
- Dev items are a separate Developer section in the native menu too (`shared/menuModel.ts`), not under View. The native menu decides dev from `!app.isPackaged`; the in-page section uses `import.meta.env.DEV`.
- Redo shows Ctrl+Y, Electron's binding on Linux and Windows (`ACTION_ACCELERATOR`), not Ctrl+Shift+Z.
- The native Edit and Window menus are explicit items that map to roles, not the `editMenu` and `windowMenu` roles, so both come from the one model. On macOS the app menu role keeps its own About item.
- About opens Settings, where the About section is, not the About section directly.
- `TitleBar` takes `menu` and `windowControls` as slot props; `AppShell` passes `AppMenu` and `WindowControls`, so the header imports neither.
