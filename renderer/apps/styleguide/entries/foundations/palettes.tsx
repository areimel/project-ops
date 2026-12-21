import { usePluginThemes } from "../../../../hooks/usePlugins";
import { paletteGroups } from "../../paletteModel";
import { PaletteCard } from "../../PaletteCard";
import type { CatalogueEntry } from "../../types";

function Palettes() {
  const groups = paletteGroups(usePluginThemes());
  return (
    <>
      {groups.map((g) => (
        <section key={g.theme} className="styleguide-palette-group">
          <h3 className="styleguide-palette-group-title label">{g.name}</h3>
          <div className="styleguide-palette-grid">
            {g.variants.map((v) => <PaletteCard key={`${v.mode}-${v.contrast}`} variant={v} />)}
          </div>
        </section>
      ))}
    </>
  );
}

export const entry = {
  id: "palettes",
  title: "Palettes",
  family: "foundations",
  source: "renderer/apps/styleguide/PaletteCard.tsx",
  exports: ["renderer/theme/themes/kojima.css", "shared/theme.ts", "shared/plugins/themes.ts"],
  purpose: "Every theme variant (light and dark, soft and hard) side by side, each drawn from its own tokens, so a palette can be judged without switching the app's theme.",
  useFor: ["Comparing the soft and hard variants of a mode.", "Checking a new theme's four blocks at a glance."],
  notFor: ["Choosing a variant in the app (Settings > Appearance does that).", "Reading the frame's own colours (see Colour)."],
  snippet: '<section data-theme="kojima" data-mode="dark" data-contrast="hard">…</section>',
  specimens: [
    { label: "All variants", wide: true, single: true, render: () => <Palettes /> },
  ],
  notes: ["The cards ignore the Dark/Light switch: each one sets its own variant.", "Plugin themes follow the built-in ones; enable one in Settings > Plugins to see it here."],
} satisfies CatalogueEntry;
