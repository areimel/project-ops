# Icons

The app has one icon set: [Pixelarticons](https://icon-sets.iconify.design/pixelarticons/) (MIT, Gerrit Halfmann), filled pixel shapes on a 24x24 grid. Every icon goes through `Icon` (`renderer/components/common/Icon.tsx`) or a component that takes an `icon` prop (`Button`, `IconButton`, `Dropdown`, `Popover`, `MenuButton`, `EmptyState`). Icons are called by their Pixelarticons names, exactly as the Iconify site spells them (`git-branch`, `external-link`).

## The known-working list

`scripts/pixel-icons.json` lists every icon the app ships, each with what it is used for. It is the list to read before picking an icon: a name in it works; a name not in it fails `pnpm typecheck`, because `IconName` is the union of these names.

Common ones: `plus` (add), `edit`, `trash` (remove), `reload` (refresh, rescan), `copy`, `save`, `check`, `close`, `search`, `filter`, `sort`, `folder`, `code` (editor), `terminal`, `link`, `external-link`, `bookmark` (pin a project), `sliders` (settings), `menu`, `chevron-up/down/left/right`, `warning-box`, `circle-info`, `kanban` (tasks), `dashboard`, `server` (resources).

## Add an icon

1. Find it on https://icon-sets.iconify.design/pixelarticons/ and copy its name.
2. Add `"<name>": "what it is for"` to `scripts/pixel-icons.json`.
3. Run `pnpm icons`. It writes `renderer/components/common/iconPaths.ts` (generated: never edit it by hand). It stops on a name the set does not have, with suggestions, and on an icon that is not plain filled paths.
4. Use it: `<Icon name="<name>" size={16} />`. Commit the list and the generated file together; `tests/scripts/pixelIcons.test.ts` fails if they disagree with each other or with the installed package.

Never draw a path by hand and never add a second icon library. A logo the set lacks (Cloudflare, Node) gets a generic icon (`cloud`) or none.

## Sizes

The shapes sit on a 2-unit grid, so they are crisp at 12, 24 and 48 px. At 14, 16, 18 and 20 px (the sizes in use today) the pixels scale and their edges may look soft. `Icon` sets `shape-rendering: crispEdges`.

## Rules

- An icon is a leading mark beside text, or an `IconButton` with a `label`; never the only carrier of meaning.
- Icons take `currentColor`; tone them with the text around them or a `.tone-*` class.
- Which icon a kind or state gets is a pure map in the screen's model (`kindIcon` in `newsModel.ts`, `attentionIcon` in `intelModel.ts`, ...), tested, not a ternary in a component.
- Updating the package (`@iconify-json/pixelarticons`): bump it, run `pnpm icons`, look at the styleguide Icons sheet, commit.
