# Theme variants: soft and hard per mode

Date: 2026-12-07. Status: approved.

## Context

Today each theme has two palettes, light and dark (`renderer/theme/themes/kojima.css`, 12 hex tokens each). The owner wants four variants per theme, modelled on Obsidian Minimal: **light soft, light hard, dark soft, dark hard**. Hard is bolder with more contrast. Soft uses gentler blacks and whites that are easier on the eyes. The system should make a new theme easy to add later. The Styleguide gets a **palette card** that shows every variant's colours at once, without switching themes. Separately, the dark `--danger` (`#ff8a7a`) reads as pink, not as an alert. It is pale because one token does two jobs: a fill behind text and readable text.

Decisions the owner made:
- **Contrast per mode.** Mode stays Light/Dark/System. Two new settings, "Light style: Soft | Hard" and "Dark style: Soft | Hard". With System you can, for example, have light soft by day and dark hard by night.
- **Danger split.** `--danger` becomes a bold true red for fills, bars and dots, with `--danger-ink` on it. A new `--danger-text` is the readable red for text and thin lines. This is the same split as `--accent` / `--accent-text`.
- **Today's Kojima becomes Hard**, pushed a little bolder. **Soft** is new: lifted charcoal and dimmer ivory in dark, a less glaring paper with softer ink in light. Both styles default to **hard**, so the app looks almost the same after the upgrade.
- **Structure only, no Theme picker.** A theme is one CSS file with four blocks plus one registry entry. The add-a-theme guide and the tests are updated. The picker is left for when a second theme exists.

Approaches considered:
- **(Chosen) Four explicit hex blocks per theme**, keyed by a new `data-contrast` attribute. Every variant is a fixed palette that the contrast tests can check token by token.
- Soft as an override layer on top of Hard. This is less CSS, but the test parser has to merge layers, and a theme author can't read one variant in one place.
- Deriving soft from hard with `color-mix`. Rejected: the colours are computed at runtime, so the hex contrast tests can't check them.

## Design

**Variant model (`shared/theme.ts`, pure, tested)**
- `CONTRASTS = [{id:"soft",name:"Soft"},{id:"hard",name:"Hard"}]`, `type Contrast`, `isContrast`.
- `WINDOW_BG: Record<ThemeId, Record<ResolvedMode, Record<Contrast, string>>>`.
- `resolveVariant(settings-like {mode, lightContrast, darkContrast}, systemDark) → {mode, contrast}` replaces the ad-hoc `resolveMode` callers. Keep `resolveMode`.
- `themeVariants(): {theme, mode, contrast, label}[]` walks THEMES × modes × CONTRASTS. The palette card entry and the tests use it, so a new theme or contrast shows up everywhere automatically.

**Settings (`shared/settings.ts`)**
- Add `lightContrast: Contrast` and `darkContrast: Contrast`, both defaulting to `"hard"`.
- Heal an unknown value to the default. No `settings_version` bump is needed, because old data heals.
- Export and import already carry the settings keys.

**Plumbing**
- `electron/window.ts`: `backgroundFor`, and `--app-theme=theme:mode:contrast` (`additionalArguments`).
- `electron/store/settings.ts` (line ~33): the window background on change.
- `electron/preload.ts`: `initialTheme()` parses the third part and falls back to "hard".
- `shared/ipc/bridge.ts`: add `initialTheme.contrast`.
- `renderer/main.tsx`.
- `renderer/theme/useTheme.ts`: `applyTheme(root, theme, mode, contrast, accent)` sets `data-contrast`, and `useTheme` returns contrast too.

**CSS (`renderer/theme/themes/kojima.css`)**
- Four blocks. The selector form is `:root[data-theme="kojima"][data-mode="dark"][data-contrast="hard"], [data-theme="kojima"][data-mode="dark"][data-contrast="hard"] { … }`.
- Each block has the 13 base tokens (12 plus `--danger-text`).
- `tokens.css` keeps deriving from `[data-theme][data-mode]`; check that the derived block still matches.
- Starting values, to be tuned until the tests pass:
  - **Dark hard:** bg `#0e0d0b`, surface `#1a1915`, raised `#24221c`, text `#f6f3ea`, muted `#b3ae9f`, line `#4a4539`.
  - **Dark soft:** bg `#1d1c18`, surface `#26241f`, raised `#2e2c26`, text `#d8d3c5`, muted `#a39e90`, line `#3a372f`.
  - **Light hard:** bg `#f6f3ea`, surface `#fffdf7`, raised `#e4dfd2`, text `#0c0b09`, muted `#4f4b42`, line `#b3ac9b`.
  - **Light soft:** bg `#e7e2d5`, surface `#eeeadf`, raised `#dbd5c6`, text `#2b2923`, muted `#5c584e`, line `#c7c0af`.
  - Accent stays safety orange in all four.
  - **Danger:** light `--danger` `#c8102e` with ink `#ffffff`, `--danger-text` `#b00d28`. Dark `--danger` about `#d42a25` with ink `#ffffff`, `--danger-text` about `#ff5c4f` (coral red, not pink).
  - Success stays per mode.

**Danger usages**
- Text and thin lines move to `--danger-text`:
  - `styles/base.css` `.tone-danger --tone-text`
  - `fields.css` (border, outline, `.field-error`)
  - `badges.css` (`.is-excluded`, tag-input invalid)
  - `settings/settings.css`
  - `shell/shell.css` error icon
  - `styleguide-sheet.css`
- Fills stay on `--danger`: `.btn-danger` in `controls.css`, and `--tone` in `.tone-danger`.
- `renderer/theme/tokenList.ts`: add `danger-text` to `BASE_TOKENS`.

**Settings UI (`renderer/settings/AppearanceSection.tsx`)**
- Two more `Field` + `Segmented` rows under Mode: "Light style" and "Dark style", options taken from `CONTRASTS`.
- Hint: "Hard is bolder, soft is easier on the eyes."
- Reuse the existing `save()`.

**Palette card (Styleguide, `renderer/apps/styleguide/`)**
- `PaletteCard.tsx` and a stylesheet (styleguide-only; not a common component because only the styleguide uses it).
- One card is a "paint chip" sheet that sets its own `data-theme` / `data-mode` / `data-contrast`, so it shows its variant whatever frame or app mode it sits in. It has:
  - a mono label header ("Kojima / Dark hard");
  - a mini scene: bg field → surface panel → raised cell, with a display-face "Aa", a body line, a muted line, an accent bar, a danger chip with ink and a success dot;
  - a swatch strip of every `BASE_TOKENS` entry, with its name and hex. The hex comes from the existing `useTokenValues` in `FoundationParts.tsx`; reuse it, don't re-implement it;
  - a contrast readout for text on bg, from `contrastRatio` in `renderer/theme/color.ts`.
- New foundation entry `entries/foundations/palettes.tsx`. It shows a grid of cards from `themeVariants()`, grouped by theme, in a 2×2 grid per theme (light/dark × soft/hard). If the `Specimen` type supports it, render it once, not once per dark/light frame. Otherwise add a small `single` flag.
- `SpecimenFrame.tsx`: frames also set `data-contrast`, from the setting for that frame's mode.

**Tests**
- `tests/theme.test.ts`:
  - parse with the new selector, over `themeVariants()`;
  - the existing AA checks on every variant;
  - `danger-text` at least 4.5:1 on the surfaces, and the `danger` fill at least 3:1 on surface and bg;
  - `WINDOW_BG` nested;
  - **soft text-on-bg contrast lower than hard**, for each theme and mode;
  - `resolveVariant` and `themeVariants`.
- Settings tests: heal the two new keys. Find them with codegraph; probably `tests/settings*.test.ts`.

**Docs**
- `docs/guides/add-a-theme.md`: four blocks and the nested `WINDOW_BG`.
- `CLAUDE.md`: the "Settings and the theme" bullet, the token list, the Styleguide note.
- `docs/guides/styleguide.md`, if it lists foundations.
- `CHANGELOG.md` entry.
- Spec `docs/superpowers/specs/2026-12-07-theme-variants-design.md`: this design, written first.

