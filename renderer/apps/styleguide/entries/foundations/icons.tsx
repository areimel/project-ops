import { ICON_NAMES, Icon } from "../../../../components/common/Icon";
import type { CatalogueEntry } from "../../types";

export const entry = {
  id: "icons",
  title: "Icons",
  family: "foundations",
  source: "renderer/components/common/Icon.tsx",
  exports: ["Icon", "IconName", "ICON_NAMES"],
  purpose: "Pixelarticons (MIT, by Gerrit Halfmann): filled pixel shapes on a 24 by 24 grid, called by their library names. They are crisp at 12, 24 and 48 px; other sizes scale the pixels. To add a name, add it to scripts/pixel-icons.json with what it is for and run pnpm icons. Icons take the colour of the text around them.",
  useFor: ["Icon-only buttons through IconButton, with a label.", "A leading mark in a button or list row."],
  notFor: ["Decoration with no job: a small leading mark in a cell or panel heading is fine, more than one is clutter.", "Meaning without a text label or tooltip."],
  snippet: "<Icon name=\"search\" size={16} />",
  specimens: [
    {
      label: "All icons at 24 and 12 (crisp), 20 and 16 (current sizes)", wide: true,
      render: () => (
        <ul className="styleguide-icons">
          {ICON_NAMES.map((n) => (
            <li key={n} className="styleguide-icon">
              <span className="styleguide-icon-pair"><Icon name={n} size={24} /><Icon name={n} size={12} /><Icon name={n} size={20} /><Icon name={n} size={16} /></span>
              <code>{n}</code>
            </li>
          ))}
        </ul>
      ),
    },
  ],
} satisfies CatalogueEntry;
