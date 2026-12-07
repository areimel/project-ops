# Appearance menu in the header, a theme per mode, and Gruvbox

Date: 2026-12-07. Status: approved.

## Context

Today the header's mode button (`renderer/shell/TitleBar.tsx`, a sun/moon/monitor `IconButton`) only cycles between System, Light and Dark. Theme and contrast can be set only in Settings > Appearance. A single `theme` setting covers both modes, and there are separate `lightContrast` and `darkContrast` settings.

The owner wants these settings in the header, in a menu with:
- a switch for light or dark;
- a "System" option that overrides the switch;
- two dropdowns, one for the light theme and one for the dark theme.

The light and dark themes can be completely different, for example "Kojima Hard" for dark and "Gruvbox Soft" for light.

Decisions the owner made:
- **Add Gruvbox now.** It is a second theme with four variants, built from the open-source Gruvbox palette, so the dropdowns really mix and match.
- **One list per dropdown.** Each dropdown lists every theme with both contrasts: Kojima Soft, Kojima Hard, Gruvbox Soft, Gruvbox Hard.
- **Same controls in Settings.** Settings > Appearance uses the same component as the header menu, with Accent kept below it.

My calls:
- The header icon opens the menu instead of cycling. Ctrl/Cmd+Shift+L (`shell.cycleMode`) still cycles through the modes.
- When System is turned off, the mode is set to the one now showing, so nothing jumps.
- While System is on, the dark switch is disabled and shows the OS's current state.

## Design

**Settings model (`shared/settings.ts`, `shared/theme.ts`)**
- Replace `theme` with `lightTheme` and `darkTheme` (`ThemeId`). Keep `lightContrast` and `darkContrast`. A mode's choice is the pair theme + contrast.
- Healing, in `healSettingsPatch`, so stored settings, the legacy import and the export bundle all get the same rule:
  - A legacy `theme` key sets both `lightTheme` and `darkTheme`, unless the new keys are present.
  - An unknown value heals to the default.
  - No version bump.
- Changes in `shared/theme.ts`:
  - `THEMES` gains `{ id: "gruvbox", name: "Gruvbox" }`.
  - `WINDOW_BG.gruvbox` is added.
  - `resolveVariant(s, systemDark)` returns `{ theme, mode, contrast }`.
  - New pure helpers:
    - `variantOptions()` returns `{ value: "kojima:soft", label: "Kojima Soft" }[]`, built from THEMES × CONTRASTS.
    - `variantKey(theme, contrast)` and `parseVariantKey(key)` convert between a theme and contrast and that key.
- Callers move from `settings.theme` to `resolveVariant(...).theme`:
  - `electron/window.ts` (background and `--app-theme`) and `electron/store/settings.ts` (background on change).
  - `renderer/theme/useTheme.ts`.
  - `renderer/apps/styleguide/SpecimenFrame.tsx` (the frame's mode picks its theme) and `FoundationParts.tsx` (its deps).
  - The `useEffect` deps in `AppearanceSection.tsx`.
- `preload` and `bridge` stay the same: they already carry theme:mode:contrast.

**Gruvbox (`renderer/theme/themes/gruvbox.css`, imported in `renderer/theme/index.css`)**
- Four blocks in Kojima's selector form, each with the 13 tokens. Gruvbox's own contrast levels map onto ours: its hard background is our hard, its soft background is our soft.
- Starting values, tuned until `tests/theme.test.ts` passes:

  | Variant | bg | surface | raised | text | muted | line |
  |---|---|---|---|---|---|---|
  | Dark hard | `#1d2021` | `#282828` | `#32302f` | `#fbf1c7` | `#bdae93` | `#504945` |
  | Dark soft | `#32302f` | `#3c3836` | `#45403d` | `#ebdbb2` | `#bdae93` | `#665c54` |
  | Light hard | `#f9f5d7` | `#fbf1c7` | `#ebdbb2` | `#282828` | `#504945` | `#bdae93` |
  | Light soft | `#f2e5bc` | `#ebdbb2` | `#d5c4a1` | `#3c3836` | `#504945` | `#bdae93` |

  - Accent is Gruvbox orange: `#fe8019` in dark, `#af3a03` in light. Ink is chosen for contrast.
  - Danger fill is `#cc241d`. `--danger-text` is `#fb4934` in dark and `#9d0006` in light.
  - Success is `#b8bb26` in dark and `#79740e` in light.
- `tests/theme.test.ts` line ~73 reads only `kojima.css` for the declared-token check. It must loop over `THEMES`. All other checks already iterate `themeVariants()`, so Gruvbox is covered automatically, as is the Palettes styleguide sheet.
- Add a notice to `THIRD_PARTY_NOTICES.md`: "Gruvbox colour palette", MIT, by Pavel Pertsev.

**Common `Popover` (`renderer/components/common/Popover.tsx`, CSS in `renderer/styles/overlays.css`)**
- A trigger `IconButton` plus a non-modal panel (`role="dialog"`, `aria-expanded`, `aria-controls`).
- Closing uses `useDismiss`: Escape closes only the topmost layer, so an open Dropdown inside closes first. An outside click also closes it.
- When it opens, focus goes to the first focusable element in the panel. Escape returns focus to the trigger.
- Props: `icon`, `label`, `align` (`end` by default), `children`, `defaultOpen` (for the styleguide).
- It needs a styleguide entry, `entries/components/Popover.tsx`, or `styleguideCoverage.test.ts` fails.
- `Switch.tsx` gains a `disabled` prop, and its styleguide entry shows the disabled state.

**Shared `ThemeControls` (`renderer/settings/ThemeControls.tsx` and the pure `renderer/settings/themeControlsModel.ts`)**
- Rows, using `Field`:
  - **Dark mode**: a `Switch`, showing the resolved mode. It is disabled while System is on.
  - **Follow system**: a `Switch`. Its hint is "Uses your operating system's light or dark setting."
  - **Light theme**: a `Dropdown` with the `variantOptions()` options and `buttonText` set to the current label.
  - **Dark theme**: the same, for dark.
- Model functions, tested in `tests/settings/themeControlsModel.test.ts`:
  - `modeFromSwitch(dark)` gives `"dark"` or `"light"`.
  - `modeFromSystemToggle(on, systemDark)` gives `"system"`, or the mode now showing.
  - `patchForVariant(mode, key)` gives `{ lightTheme, lightContrast }` or the dark pair.
- Saving goes through `useSettings()`'s update, with the same error logging that `AppearanceSection` uses.
- `AppearanceSection.tsx` replaces its Mode, Light style and Dark style rows with `<ThemeControls />`. Accent stays.

**Header (`renderer/shell/TitleBar.tsx`, `AppShell.tsx`, `shell.css`)**
- The mode `IconButton` becomes a `Popover`:
  - It keeps the icon `MODE_ICON[mode]` and the label "Appearance".
  - Its title is `hintOf("shell.cycleMode")`, so the shortcut still shows in the tooltip.
  - Its panel holds a small "Appearance" label and `<ThemeControls compact />`.
- `onCycleMode` is removed from the TitleBar props. The command stays in `useShellCommands`.

## Verification

- `pnpm typecheck && pnpm test` exit 0 after each commit. `pnpm build:release` passes `check-release.mjs`.
- Build, then capture through `scripts/capture.mjs`, in Xephyr only:
  - The header menu opened: eval clicks `[aria-label="Appearance"]`, shown in dark and light.
  - A mixed setup: seed `settings.json` with `{"version":1,"values":{"mode":"light","lightTheme":"gruvbox","lightContrast":"soft","darkTheme":"kojima"}}`. Check that the dashboard is Gruvbox light soft.
  - The legacy `theme` key still heals: an old `settings.json` with `"theme":"kojima"` loads.
  - Settings > Appearance, showing the shared controls.
  - The Styleguide Palettes sheet, showing eight cards.
- In the eval: toggle Follow system off and check that `data-mode` stays the same. Pick "Gruvbox Hard" in the dark dropdown and check that `document.documentElement.dataset.theme` becomes `gruvbox`.
