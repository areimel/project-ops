import { Barcode, DotGrid, HazardBand, RegMarks, Stamp } from "../../../../components/common/Graphics";
import type { CatalogueEntry } from "../../types";

export const entry = {
  id: "graphics",
  title: "Graphics",
  family: "display",
  source: "renderer/components/common/Graphics.tsx",
  exports: ["HazardBand", "Barcode", "RegMarks", "Stamp", "DotGrid"],
  purpose: "The spec-plate decorations: a hazard-striped band with a label plate, a barcode drawn from an id, corner registration marks, a double-ruled stamp and a dot grid. Each takes an optional className.",
  useFor: [
    "Marking one record or screen as the file in front of you: the project page's plate and the catalogue header.",
    "Stamp for a status in a tone (accent, muted, danger, success); a success stamp is plain text colour, not green.",
    "Barcode as an identity mark derived from an id (barcodeBars in graphicsModel.ts); it fills the width of its box and takes a height in pixels.",
  ],
  notFor: [
    "Ordinary sections, toolbars, cards or dialogs: they use the kicker head and hairlines only.",
    "A status that shares a row with other text: use StatusDot or Badge.",
  ],
  snippet: "<HazardBand>File {fileSerial(p.id)}</HazardBand>\n<RegMarks />\n<Stamp tone=\"danger\">Missing</Stamp>\n<Barcode id={p.id} height={40} />\n<DotGrid />",
  specimens: [
    { label: "HazardBand", wide: true, render: () => <HazardBand>File PO-0123-4567-89AB</HazardBand> },
    {
      label: "RegMarks",
      render: () => <div style={{ position: "relative", width: 160, height: 64 }}><RegMarks /></div>,
    },
    {
      label: "Stamp tones",
      render: () => (
        <div className="styleguide-row">
          <Stamp>Active</Stamp>
          <Stamp tone="muted">Paused</Stamp>
          <Stamp tone="danger">Missing</Stamp>
          <Stamp tone="success">Live</Stamp>
        </div>
      ),
    },
    { label: "Barcode, 40 px", width: 280, render: () => <Barcode id="0123456789abcdef" /> },
    { label: "Barcode, 16 px", width: 280, render: () => <Barcode id="0123456789abcdef" height={16} /> },
    { label: "DotGrid", render: () => <DotGrid /> },
  ],
  notes: [
    "The band, barcode, marks and dot grid are aria-hidden; the stamp carries text and is not.",
    "RegMarks position themselves in the nearest positioned ancestor, so give the container position: relative.",
    "Styles are in renderer/styles/graphics.css (hazard, barcode, reg-mark, stamp, dotgrid).",
  ],
} satisfies CatalogueEntry;
