# Add a theme

A theme is one CSS file with four colour blocks: light soft, light hard, dark soft and dark hard. Each block gives 13 colour tokens. The window background and the contrast tests pick the theme up from a short list. There are two themes today (Kojima and Gruvbox). Settings and the header's Appearance menu list every theme in their Light theme and Dark theme dropdowns, built from `THEMES` in `shared/theme.ts` (`variantOptions()`), so a new theme needs no picker code. The settings store each mode's theme as `lightTheme` and `darkTheme`, and heal an unknown id to the default.

Example id: `slate`.

## Files to touch

| File | What |
| --- | --- |
| `renderer/theme/themes/slate.css` | the four colour blocks |
| `renderer/theme/index.css` | `@import "./themes/slate.css";` |
| `shared/theme.ts` | add to `THEMES` and `WINDOW_BG` (the dropdowns and the styleguide's Palettes sheet pick it up from there) |

## Steps

1. Copy `renderer/theme/themes/kojima.css` to `slate.css` and change `kojima` to `slate` in every selector. Keep the selector form exactly (the tests read it): `:root[data-theme="slate"][data-mode="light"][data-contrast="soft"], [data-theme="slate"][data-mode="light"][data-contrast="soft"] { ... }`, and the same for `light` `hard`, `dark` `soft` and `dark` `hard`.
2. Each block must define these tokens, each as a six-digit hex colour, and nothing else: `--bg --surface --surface-raised --text --text-muted --line --accent --accent-text --accent-ink --danger --danger-text --danger-ink --success`.
   - `--accent-ink` is text on an accent fill; `--danger-ink` text on a danger fill.
   - `--accent-text` is the accent when used as text or a thin line; make it darker than `--accent` on light themes if needed.
   - `--danger` is a bold red fill (bars, dots, the danger button, tone fills). `--danger-text` is the readable red for text, field errors and thin lines; on dark themes it is a lighter coral, not the fill red.
   - `--line` is decoration only. Control borders use `--text-muted`.
3. Import it in `renderer/theme/index.css`.
4. In `shared/theme.ts` add `{ id: "slate", name: "Slate" }` to `THEMES`, and `slate` to `WINDOW_BG` nested by mode and then contrast: `slate: { light: { soft: "<--bg light soft>", hard: "<--bg light hard>" }, dark: { soft: "...", hard: "..." } }`. The window background colour is set by main before the page paints, so each value must equal that block's `--bg`; the test compares them.
5. Run `pnpm test`. `tests/theme.test.ts` runs every check over every variant (every theme, mode and contrast): the exact token set; `WINDOW_BG` equals `--bg`; text and muted text at least 4.5:1 on `--bg`, `--surface` and `--surface-raised`; ink on accent and on danger at least 4.5:1; accent text, danger text and success at least 4.5:1 on the surfaces; danger text at least 4.5:1 on `--bg`; the danger fill and the accent line and muted text at least 3:1; and soft text on `--bg` has less contrast than hard, for each theme and mode.
6. Look at it: `pnpm dev`, then choose the theme in the header's Appearance menu (or seed `settings.json` with `{"version":1,"values":{"lightTheme":"slate","darkTheme":"slate","lightContrast":"soft","darkContrast":"hard"}}` before the first launch), then check the projects screen, the edit dialog and Settings in all four variants. The styleguide's Palettes sheet (Foundations) shows a card for every variant of every theme at once, with its colour swatches and contrast readout, so it is the quickest check.

Soft and hard are two readings of the same theme. Hard is the bolder one: the darkest dark and the brightest light, and the most contrast. Soft lifts the darkest dark toward charcoal and dims the brightest light toward a less glaring paper, with softer text. Keep the text at least 4.5:1 on every surface in both; the soft text must still be measurably lower in contrast than the hard one, or the test fails.

Derived colours (hover, selected, scrim, focus, the primary button's glitch copy) come from these tokens in `renderer/theme/tokens.css`; do not define them in a theme. The user's accent override (Settings) replaces `--accent`, `--accent-ink` and `--accent-text` at runtime on top of any theme.

The website has its own tokens in `website/src/styles/global.css`; a new app theme does not change it.

## Checklist

- [ ] `pnpm test` exit 0
- [ ] the theme appears in the Light theme and Dark theme dropdowns, in Settings and in the header's Appearance menu
- [ ] all four variants (light and dark, soft and hard) apply, and system mode picks the right one
- [ ] no flash of the wrong colour when the window opens
