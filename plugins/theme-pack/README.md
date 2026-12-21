# Theme pack

Four colour themes for Project Ops as plain data: Solarized, Tokyo Night, Rosé Pine and Everforest. Each has a light and a dark form, and each form has a soft and a hard contrast, so 16 variants in all. The plugin has no code and no CSS: `manifest.json` holds the colours, and Project Ops checks them against its contrast rules (`pnpm theme:check plugins/theme-pack` reports every rule; it ends with `0 failed`).

## Install

Settings > Plugins > Install from folder, then pick this folder (it holds `manifest.json` and this file). Enable it, then choose a theme under Settings > Appearance (Light theme and Dark theme). Theme ids are `theme-pack.solarized`, `theme-pack.tokyo-night`, `theme-pack.rose-pine` and `theme-pack.everforest`.

## Credits and licences

| Theme | Source | Licence (as found upstream) |
| --- | --- | --- |
| Solarized | https://github.com/altercation/solarized | MIT, Copyright (c) 2011 Ethan Schoonover |
| Tokyo Night, dark | https://github.com/enkia/tokyo-night-vscode-theme (`LICENSE.txt`) | MIT, Copyright (c) 2018-present Enkia |
| Tokyo Night, light ("Day") | https://github.com/folke/tokyonight.nvim | Apache-2.0 (the LICENSE file keeps the template's `Copyright [yyyy] [name of copyright owner]`) |
| Rosé Pine | https://github.com/rose-pine/rose-pine-theme and https://github.com/rose-pine/neovim | MIT, Copyright (c) 2023 Rosé Pine |
| Everforest | https://github.com/sainnhe/everforest | MIT, Copyright (c) 2019 sainnhe |

The notices are also in the app's `THIRD_PARTY_NOTICES.md`.

## What was verified upstream

Checked against the repositories above on 2026-12-21: every licence; Solarized's sixteen colours (README table); Tokyo Night dark (enkia's `themes/tokyo-night-color-theme.json` and `tokyo-night-storm-color-theme.json`, and folke's `extras/lua/tokyonight_night.lua` for `#c0caf5`, `#292e42`, `#9ece6a`); Tokyo Night Day (folke's `extras/lua/tokyonight_day.lua`); Rosé Pine Main, Moon and Dawn (the `rose-pine/neovim` palette file, which has Dawn text as `#464261`; the official Dawn text `#575279` was not found in a file I could fetch); Everforest's dark and light backgrounds and accents (`autoload/everforest.vim`).

Not verified: the Rosé Pine palette repository (`rose-pine/palette`) could not be read, so Rosé values rest on the neovim port; Dawn text `#575279` is the plan's value. Where a value below says "invented", it is a step between two stock colours that the palette does not have.

## The mapping

`bg`, `surface` and `surface-raised` are three background steps (in light, `surface-raised` is the darkest of the three). `text` is the strongest foreground, `text-muted` a quieter one, `line` a decorative step. `accent` is the theme's signature colour, `danger` its red, `success` its green. `accent-ink` and `danger-ink` are the text on those fills. Hard takes the deepest dark or brightest light page and the strongest text; soft moves `bg` and `text` one step toward each other.

## Colours that differ from the stock palette

Only changes forced by the contrast rules, or steps the palette does not have. "Stock" is the nearest upstream colour for that role.

### Solarized

Stock: base03 `#002b36`, base02 `#073642`, base01 `#586e75`, base0 `#839496`, base1 `#93a1a1`, base2 `#eee8d5`, base3 `#fdf6e3`, red `#dc322f`, blue `#268bd2`, green `#859900`.

| Token | Variant | Stock | Used | Why |
| --- | --- | --- | --- | --- |
| bg | dark hard | `#002b36` | `#00212b` | deeper page for hard; base03 becomes the surface |
| surface-raised | dark soft | none | `#0a3a46` | a step above base02 |
| surface-raised | light | none | `#e4ddc6` | a step below base2 |
| text-muted | dark | `#839496` | `#93a1a1` hard, `#95a5a5` soft | base0 is 4.3 on the raised surface |
| text | dark soft | `#93a1a1` | `#98a6a6` | 4.4 on the raised surface |
| accent-text | dark | `#268bd2` | `#4aa3e6` hard, `#53a8e7` soft | blue is 3.5 on base02 |
| danger | dark | `#dc322f` | `#e8514e` | dark text on the stock red is 3.6 |
| danger-text | dark | `#dc322f` | `#f0716e` hard, `#f27f7d` soft | red text needs 4.5 |
| success | dark | `#859900` | `#9db01a` | 4.1 on base02 |
| text | light | `#586e75` | `#073642` hard, `#455b62` soft | base01 is 4.4 on base2 |
| text-muted | light | `#657b83` | `#4c6169` hard, `#4a5f66` soft | darkened along its hue |
| accent | light | `#268bd2` | `#1f6fae` | blue is 3.0 on base2 |
| accent-text | light | `#268bd2` | `#1b6199` | 4.2 as text on the raised surface |
| danger, danger-text | light | `#dc322f` | `#c02a28`, `#b02624` | darker red for text |
| success | light | `#859900` | `#526000` | green is 2.6 on base2 |
| line | light | none | `#b9b5a3` | decorative, not checked |

### Tokyo Night

Dark from enkia's Night (hard) and Storm (soft): `#16161e`, `#1a1b26`, `#1f2335`, `#24283b`, text `#a9b1d6`, blue `#7aa2f7`, red `#f7768e`. Light from folke's Day: bg `#e1e2e7`, bg_dark `#d0d5e3`, bg_highlight `#c4c8da`, fg `#3760bf`, fg_dark `#6172b0`, blue `#2e7de9`, green `#587539`, red1 `#c64343`. The plan's enkia Light values were not used (the owner picked Day).

| Token | Variant | Stock | Used | Why |
| --- | --- | --- | --- | --- |
| text | dark hard | `#a9b1d6` | `#c0caf5` | the stronger foreground (folke Night fg) |
| text-muted | dark | `#565f89` comment | `#8089b3` hard, `#9aa3c6` soft | comment is 2.8; `#8089b3` is enkia Storm's terminal foreground |
| surface-raised | dark soft | none | `#2c3146` | a step above `#292e42` |
| surface | dark soft | `#292e42` | `#292e42` | folke bg_highlight |
| text | light | `#3760bf` | `#243c7c` hard, `#34508e` soft | darker along its blue hue, to reach 4.5 on `#c4c8da` |
| text-muted | light | `#6172b0` | `#3d4a80` | fg_dark is 3.0 |
| accent | light | `#2e7de9` | `#1f55b5` | dark text on the accent button needs 4.5 |
| accent-text | light | `#2e7de9` | `#1b4a9a` | accent text on the raised surface |
| danger | light | `#c64343` | `#b83434` | contrast with its ink |
| danger-text | light | `#c64343` | `#8e2828` | 4.5 on the raised surface |
| success | light | `#587539` | `#3f5a26` | 4.5 on the raised surface |
| line | light | none | `#a8aecb` | decorative |

### Rosé Pine

Stock Main: base `#191724`, surface `#1f1d2e`, overlay `#26233a`, muted `#6e6a86`, subtle `#908caa`, text `#e0def4`, love `#eb6f92`, iris `#c4a7e7`, foam `#9ccfd8`. Moon: `#232136`, `#2a273f`, `#393552`. Dawn: `#faf4ed`, `#fffaf3`, `#f2e9e1`, subtle `#797593`, love `#b4637a`, iris `#907aa9`, pine `#286983`.

| Token | Variant | Stock | Used | Why |
| --- | --- | --- | --- | --- |
| surface-raised | dark soft | `#393552` | `#35324d` | slightly darker so muted and danger text pass |
| text | dark soft | `#e0def4` | `#d0cde8` | one step quieter than hard |
| text-muted | dark soft | `#908caa` | `#a3a0b9` | 3.6 on the raised surface |
| danger-text | dark soft | `#eb6f92` | `#ee85a2` | 4.0 on the raised surface |
| surface-raised | light soft | none | `#ede2da` | Dawn's soft page is overlay, so the raised step is invented |
| text | light | `#575279` | `#464261` hard, `#575279` soft | hard is the neovim palette value |
| text-muted | light | `#797593` | `#625e7c` | subtle is 3.7 on overlay |
| accent | light | `#907aa9` | `#75599a` | iris is 3.2 on Dawn |
| accent-text | light | `#907aa9` | `#6f5592` | accent text on the raised surface |
| danger | light | `#b4637a` | `#a04a63` | 3.8 against its ink |
| danger-text | light | `#b4637a` | `#8f4259` | 4.5 on the raised surface |
| line | light | `#cecacd` | `#cecacd` | stock highlight_high |

### Everforest

Stock dark backgrounds hard `#272e33`, `#2e383c`, `#374145`; soft `#333c43`, `#3a464c`, `#434f55`; fg `#d3c6aa`; red `#e67e80`, green `#a7c080`, aqua `#83c092`; grey2 `#9da9a0`. Light hard `#fffbef`, `#f8f5e4`, `#f2efdf`; soft `#f3ead3`, `#eae4ca`, `#e5dfc5`; fg `#5c6a72`; red `#f85552`, green `#8da101`, aqua `#35a77c`.

| Token | Variant | Stock | Used | Why |
| --- | --- | --- | --- | --- |
| text | dark hard | `#d3c6aa` | `#e1d5b9` | hard needs stronger text than soft, which keeps the stock fg |
| text-muted | dark | `#9da9a0` | `#a8b3aa` hard, `#b0bab2` soft | 4.3 on the raised surface |
| surface, surface-raised | dark soft | `#3a464c`, `#434f55` | `#38434a`, `#3f4a50` | a little darker so coloured text passes |
| accent-text | dark soft | `#a7c080` | `#aec58a` | 4.2 on the raised surface |
| danger-text | dark | `#e67e80` | `#ed9a9c` hard, `#f3a6a8` soft | 3.1 to 4.4 on the raised surface |
| success | dark soft | `#83c092` | `#8fcb9d` | 4.0 on the raised surface |
| text | light | `#5c6a72` | `#4c5960` hard, `#55636a` soft | hard stronger; soft darkened for 4.5 on its surfaces |
| text-muted | light | `#829181` | `#5f6e63` hard, `#566459` soft | grey2 is 2.9 |
| accent-text | light | `#8da101` | `#5f7200` hard, `#566700` soft | green as text |
| accent-ink, danger-ink | light | `#fffbef` | `#14191c` | light ink on `#8da101` is 2.6; dark ink reaches 4.5 |
| danger | light | `#f85552` | `#e44a47` | 3:1 on the surface and 4.5 for the dark ink |
| danger-text | light | `#f85552` | `#c23a38` hard, `#af3432` soft | red text |
| success | light | `#35a77c` | `#217a58` hard, `#1e6e4f` soft | aqua is 3.0 |
| line | light | none | `#d3cdb0`, `#c9c2a3` | decorative |
