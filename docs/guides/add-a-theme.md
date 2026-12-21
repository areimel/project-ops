# Add a theme

The runbook for a new built-in app theme. A theme can also be a plugin (a folder with colours in its manifest, no CSS file, no app release); that route is in [Write a plugin](write-a-plugin.md), and the theme pack (`plugins/theme-pack/`) is its example. Use this guide for a theme that ships inside the app.

The runbook. Follow it in order: pick a palette, write the CSS, run `pnpm theme:check <id>` until it is clean, then look at it. The contrast rules are in code (`shared/theme/contrastRules.ts`), so most mistakes show up in the report before anyone opens the app.

Examples use the id `slate`. The five built-in themes are Kojima (`renderer/theme/themes/kojima.css`), Gruvbox (`gruvbox.css`), Nord (`nord.css`), Monokai (`monokai.css`) and Catppuccin (`catppuccin.css`); read the ones closest to your palette before you start. Gruvbox and Catppuccin are the models for a palette that has its own light and dark forms, Nord for a cool palette, and Monokai for a dark-only palette whose light variants were derived.

## What a theme is

- One CSS file in `renderer/theme/themes/` with four blocks: light soft, light hard, dark soft and dark hard (mode x contrast).
- Each block sets the same 13 base tokens (`BASE_TOKENS` in `shared/theme/tokens.ts`), each as a six-digit hex colour, and nothing else.
- Everything else colour-wise is derived in `renderer/theme/tokens.css` (`--hover`, `--pressed`, `--selected`, `--scrim`, `--grid`, `--control-border`, `--focus`, `--glitch-a`, `--glitch-b`). Never set a derived token in a theme.
- The accent override in Settings replaces `--accent`, `--accent-ink` and `--accent-text` at runtime, on top of any theme.
- Type, spacing, shape and motion tokens are shared by all themes. A theme changes colour only.
- The settings keep one theme and one contrast per mode: `lightTheme` with `lightContrast`, `darkTheme` with `darkContrast`. A stored value that is neither a built-in id nor a plugin theme reference heals to the default; a plugin reference is kept while its plugin is missing, and the default shows until it is back.
- Built-in ids are bare words (`kojima`); a plugin theme is `<pluginId>.<themeId>` (`theme-pack.solarized`). `THEMES` in `shared/theme.ts` is the built-in list only; plugin themes come from the plugins that are switched on.
- Once the theme is in `THEMES` (`shared/theme.ts`) it shows by itself in the Light theme and Dark theme dropdowns (Settings > Appearance and the header's Appearance menu, both built from `variantOptions()`) and on the styleguide's Palettes sheet (`themeVariants()`). There is no picker code to write.

## Quick start

| File | What |
| --- | --- |
| `renderer/theme/themes/slate.css` | the four colour blocks |
| `renderer/theme/index.css` | `@import "./themes/slate.css";` |
| `shared/theme.ts` | an entry in `THEMES` and one in `WINDOW_BG` |
| `THIRD_PARTY_NOTICES.md` | a `## <name> colour palette` section, when the palette has a licence |

1. Pick the source palette and note its licence ([Pick a source palette](#pick-a-source-palette)).
2. Copy `renderer/theme/themes/kojima.css` to `slate.css`. Change `kojima` to `slate` in every selector and rewrite the header comment.
3. Keep the selector form exactly, because `parseThemeBlock` and the tests read it with a regular expression: `:root[data-theme="slate"][data-mode="light"][data-contrast="soft"],` then a newline and `[data-theme="slate"][data-mode="light"][data-contrast="soft"] {`, with the declarations inside and a closing `}` on its own. Repeat for `light` `hard`, `dark` `soft` and `dark` `hard`. A block must hold only `--name: #rrggbb;` lines (no nested braces).
4. Fill the 13 tokens in each block ([Colour roles](#colour-roles), [Soft and hard](#soft-and-hard)).
5. Add `@import "./themes/slate.css";` to `renderer/theme/index.css`.
6. In `shared/theme.ts` add `{ id: "slate", name: "Slate" }` to `THEMES`, and `slate: { light: { soft: "<--bg>", hard: "<--bg>" }, dark: { soft: "<--bg>", hard: "<--bg>" } }` to `WINDOW_BG`. Main sets the window colour from this before the page paints, so each value must equal that block's `--bg`.
7. Add the notice to `THIRD_PARTY_NOTICES.md` if the palette has a licence.
8. Run `pnpm theme:check slate` and fix until it ends with `0 failed` ([Tuning loop](#tuning-loop)).
9. Run `pnpm typecheck && pnpm test`. Check the exit status itself.
10. Look at it ([Look at it](#look-at-it)), then commit ([Checklist](#checklist)).

## Pick a source palette

A palette that already has light and dark forms and a hard/soft idea saves the most work (Gruvbox does). One you have to invent from is fine; the rules below do not care where the colours come from.

1. Licence. Note it before you copy any colour. MIT and similar licences need the notice text kept: add a section to `THIRD_PARTY_NOTICES.md` (the Gruvbox one is the model: a `## <name> colour palette` heading, the source URL, the licence and copyright line, then the licence text). Settings > About lists the `##` headings.
2. Name and id. The name is for people ("Slate"); the id is lower case, letters only, and is the file name, the selector value and the `THEMES` key.
3. Before writing CSS, write down from the source palette:
   - its background ramp, darkest to lightest, for both modes (typically five or six steps);
   - its foreground ramp (the text colours, strongest to quietest);
   - its accent, its red and its green, each in the bright form and the darker form. Dark themes use the bright forms; light themes use the dark ones.

## Colour roles

| Token | What the app uses it for | How to pick it |
| --- | --- | --- |
| `--bg` | the page behind everything; the window colour (`WINDOW_BG`) | Dark: the darkest background step. Light: the page paper, a step off the surface. |
| `--surface` | cards, panels, fields | Dark: one step lighter than `--bg`. Light: Kojima has it brighter than `--bg`; Gruvbox has it a step darker than `--bg` on hard and brighter on soft. Pick it from the source ramp and let the report decide. |
| `--surface-raised` | dialogs, menus, hovered or inset blocks | Dark: the lightest of the three. Light: the darkest of the three in both existing themes. Either way it is the surface furthest from `--text`, which makes it the hardest one for coloured text to pass on. |
| `--text` | body text | The strongest foreground step. 4.5:1 on all three backgrounds. |
| `--text-muted` | secondary text and control borders (`--control-border` is this token) | A quieter foreground step. 4.5:1 on all three backgrounds, because a border must also reach 3:1 and text must reach 4.5. |
| `--line` | decorative rules and the drafting grid only | A step between the surfaces and the muted text. Not checked; never use it for a control border. |
| `--accent` | accent fills: primary button, bars, status light | The palette's accent. Same in light and dark for Kojima; Gruvbox uses the bright orange on dark and the darker one on light. |
| `--accent-ink` | text on an accent fill | Whichever of the darkest or lightest palette colours reaches 4.5:1 on `--accent`. |
| `--accent-text` | the accent used as text, the focus ring and the selection bar | Equal to `--accent` when that passes; on light themes darker than `--accent` (Gruvbox: `#af3a03` fill, `#9d3402` text). |
| `--danger` | danger fills: danger button, bars, status dots | Dark: the bright red. Light: the darker red. Needs 3:1 on `--bg` and `--surface`. |
| `--danger-ink` | text on a danger fill | Light or dark palette extreme, whichever reaches 4.5:1 on `--danger`. |
| `--danger-text` | danger text, field errors, thin lines | Readable red on all three backgrounds (4.5:1). On dark themes a lighter coral than the fill. |
| `--success` | success text and marks | A green that reaches 4.5:1 on `--surface` and `--surface-raised`. Not checked on `--bg`. |

The three backgrounds are a ladder. Dark runs `--bg` (darkest), `--surface`, `--surface-raised` (lightest). Light is not a mirror image. In both shipped themes `--surface-raised` is the darkest of the three on light; `--surface` is brighter than `--bg` in Kojima and in Gruvbox soft, and a step darker in Gruvbox hard. Do not assume; run the report.

Fill and text come as pairs. The fill (`--accent`, `--danger`) paints a button or a dot and has `--accent-ink` or `--danger-ink` on top. The text colour (`--accent-text`, `--danger-text`) is the same hue chosen to read as text on the surfaces. They may be one value or two.

## Soft and hard

Soft and hard are two readings of one theme. Hard is the bolder one: the darkest dark and the brightest light, the strongest text. Soft is easier on the eyes: the page and the text are pulled toward each other. Both must pass every rule; soft text on `--bg` must still be lower in contrast than hard.

Recipe:

1. Write the hard blocks first, from the palette's hard-contrast backgrounds and strongest foreground.
2. Make the soft blocks by moving `--bg` toward the palette's softer background and `--text` one step quieter. Leave the accent, danger, success and ink tokens alone unless the report says otherwise.
3. Change the surfaces as little as you can. Coloured text is checked on `--surface-raised`, so dimming surfaces costs contrast for every coloured token ([Known pitfalls](#known-pitfalls)).

Worked examples, from `pnpm theme:check` (text on `--bg`):

| Variant | Kojima `--bg` / `--text` | Ratio | Gruvbox `--bg` / `--text` | Ratio |
| --- | --- | --- | --- | --- |
| Light hard | `#f6f3ea` / `#0c0b09` | 17.7 | `#f9f5d7` / `#282828` | 13.4 |
| Light soft | `#e7e2d5` / `#2b2923` | 11.2 | `#f2e5bc` / `#3c3836` | 9.2 |
| Dark hard | `#0e0d0b` / `#f6f3ea` | 17.5 | `#1d2021` / `#fbf1c7` | 14.5 |
| Dark soft | `#1d1c18` / `#d8d3c5` | 11.4 | `#282828` / `#ebdbb2` | 10.7 |

Soft is below hard in every row. Kojima soft also lowers the dark surfaces to `#232119` and `#27251f` and uses a paler paper for light; Gruvbox soft keeps the hard surfaces on light and steps all three dark backgrounds down one grey.

## Contrast rules

`shared/theme/contrastRules.ts` is the source of truth: `CONTRAST_RULES` is one list of 18 pairs. Main uses the same list to count the contrast warnings of a plugin theme, and `pnpm theme:check <plugin folder>` reports it for a plugin. `tests/theme.test.ts` (run by `pnpm test`) and `pnpm theme:check` both read that list, so they cannot disagree. If this table and the file differ, the file wins.

| Pair (text on background) | Minimum | Where it shows up |
| --- | --- | --- |
| `text` on `bg`, `surface`, `surface-raised` | 4.5 | body text |
| `text-muted` on `bg`, `surface`, `surface-raised` | 4.5 | muted text; control borders (`--control-border`) |
| `accent-ink` on `accent` | 4.5 | text on the accent button |
| `danger-ink` on `danger` | 4.5 | text on the danger button |
| `accent-text` on `surface`, `surface-raised` | 4.5 | accent text; focus ring and selection bar on surfaces |
| `accent-text` on `bg` | 3 | focus ring and selection bar |
| `danger-text` on `bg`, `surface`, `surface-raised` | 4.5 | danger text, field errors |
| `success` on `surface`, `surface-raised` | 4.5 | success text |
| `danger` on `surface`, `bg` | 3 | danger button and status dots |

Where a pair would need both 4.5 and 3, the higher one is kept. The test and `theme:check` also check, outside that list:

- the block exists and has exactly the 13 base tokens, no more and no fewer;
- `WINDOW_BG[theme][mode][contrast]` equals that block's `--bg` (case is ignored);
- per mode, soft `--text` on `--bg` has lower contrast than hard (`softBelowHard`).

`pnpm theme:check` ends with `<id>: N checks, M failed` and exits 1 if any failed. A clean Gruvbox run:

```
$ pnpm theme:check gruvbox
...
gruvbox Dark soft
  text / bg                      10.7  >= 4.5  ok
  ...
  accent-text / surface-raised    4.6  >= 4.5  ok
  danger-text / surface-raised    4.5  >= 4.5  ok
  ...
gruvbox light: soft text contrast below hard  ok

gruvbox dark: soft text contrast below hard  ok

gruvbox: 86 checks, 0 failed
```

With no argument it checks every theme. An unknown id prints the known ones and exits 1. A new theme is checked only after it is in `THEMES` and has a file, so do step 6 of the quick start before the first run.

## Tuning loop

1. Run `pnpm theme:check slate`.
2. Read the lines marked `FAIL`. The columns are the pair, the measured ratio, the minimum and the verdict.
3. `try <hex>` is the foreground moved toward black or white (whichever is further from the background) until the pair passes. It is the nearest passing colour in that direction, not a good colour. Prefer a nearby step from the source palette that passes; use the suggestion when none does.
4. Before darkening or lightening a foreground, check whether a background is the problem. If several coloured tokens fail on the same background, move that background.
5. Fix, then re-run until `0 failed`.

A real failure (Gruvbox dark soft with `--surface-raised` set to the stock soft value `#45403d`, tried in a scratch copy):

```
gruvbox Dark soft
  accent-text / surface-raised    4.0  >= 4.5  FAIL  try #fe933c  (accent text)
  danger-text / surface-raised    4.0  >= 4.5  FAIL  try #ff8e7d  (danger text)
...
gruvbox: 86 checks, 2 failed
```

Both suggestions lighten the text. The better fix, which is what Gruvbox shipped, was to lower the surface (next section).

## Known pitfalls

All from building Gruvbox, plus one from Kojima. Ratios are from `pnpm theme:check` or computed with the same formula.

| Where | Stock value | Final value | Why |
| --- | --- | --- | --- |
| Dark soft surfaces | `--bg` `#32302f`, `--surface` `#3c3836`, `--surface-raised` `#45403d` | `#282828`, `#32302f`, `#3c3836` (the next greys down) | On the stock raised surface accent text and danger text reach only 4.0:1. Coloured text is checked on `--surface-raised`, so the lightest dark surface sets the limit. On soft dark keep the surfaces low and lift the text instead. |
| Dark danger fill | `--danger` `#cc241d` | `#fb4934` with `--danger-ink` `#1d2021`; `--danger-text` `#ff7a66` | The darker red is 2.1 to 3.0:1 on the dark backgrounds and needs 3. On dark themes the fill red is usually the bright one, with dark ink, and the text colour is a lighter coral. |
| Light accent text | `--accent-text` `#af3a03` | `--accent` stays `#af3a03`, `--accent-text` `#9d3402` | `#af3a03` is 4.46:1 on `#ebdbb2`, just under 4.5. `--accent-text` may differ from `--accent`; darken it a step on light. |
| Light success | `--success` `#79740e` | `#625d09` | `#79740e` is 3.55:1 on `#ebdbb2`. |
| Light soft | dimming all three backgrounds | hard surfaces (`#fbf1c7`, `#ebdbb2`) under a softer `--bg` `#f2e5bc` and softer text `#3c3836` | Soft comes from the page and the text. Dimming the surfaces costs contrast for every coloured token. |
| Kojima dark soft | surfaces near the hard ones | `#232119` and `#27251f` | Same issue: the surfaces had to come down for the orange accent text to stay readable. Its danger fill on the dark surface is 3.2:1, close to the 3 floor. |
| Soft below hard | soft `--text` as strong as hard | one step quieter | `softBelowHard` fails when soft text has as much contrast as hard text. |

## Look at it

The report proves the numbers. It does not show whether the theme looks right.

1. The Palettes sheet. `pnpm dev`, click Styleguide in the sidebar, then Foundations > Palettes. It shows one card per variant of every theme at once, with swatches and a contrast readout. This is the quickest check for all four variants.
2. The header Appearance menu. Hover the mode button in the title bar (or click it), then pick the theme in Light theme and Dark theme. Settings > Appearance has the same controls.
3. A capture, for a check without a person at the keyboard. Always go through `scripts/capture.mjs`, which runs Electron inside the nested Xephyr display; never launch Electron on the desktop. Build first, seed a profile, write the settings, then capture:

```bash
pnpm exec vite build --configLoader runner && pnpm build:electron
node scripts/capture-seed.mjs /tmp/slate-profile
echo '{"version":1,"values":{"mode":"light","lightTheme":"slate","lightContrast":"soft","darkTheme":"slate","darkContrast":"hard"}}' > /tmp/slate-profile/settings.json
node scripts/capture.mjs --out /tmp/slate-light-soft.png --profile /tmp/slate-profile --delay 4000
```

Change `mode` and the contrast values and capture again for the other variants. Add `--link project-ops://open/projects` or `--link project-ops://open/tasks` to land on another screen. Use a fresh profile directory for each run, because once `project-ops.db` exists the JSON files are no longer read. A first-launch capture imports the seeded JSON, so write `settings.json` before the first capture with that profile.

What to check by eye, in all four variants:

- the status plate on the dashboard: readouts and the status line;
- danger and accent text (an overdue task, a missing project, field errors);
- a dialog and the edit form: field borders visible, focus ring visible;
- the activity calendar (its levels mix `--surface-raised` and `--accent`, so low levels must be distinguishable from empty days);
- the header Appearance menu;
- Settings.

## Checklist

- [ ] `pnpm theme:check <id>` ends with `0 failed`
- [ ] `pnpm typecheck && pnpm test` exit 0
- [ ] the theme appears in the Light theme and Dark theme dropdowns, in Settings and in the header's Appearance menu
- [ ] all four variants apply (Palettes sheet, or a capture of each), and system mode picks the right one
- [ ] no flash of the wrong colour when the window opens (`WINDOW_BG` equals `--bg`)
- [ ] the licence notice is in `THIRD_PARTY_NOTICES.md`, if the palette has one

One commit, with the subject `Theme: add <Name> (soft and hard, light and dark)` and a body saying where the palette comes from and what you changed from its stock values and why.

The website has its own tokens in `website/src/styles/global.css`; a new app theme does not change it.
