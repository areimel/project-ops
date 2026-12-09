import { SerialTag } from "../../../../components/common/SerialTag";
import type { CatalogueEntry } from "../../types";

const noop = () => undefined;

export const entry = {
  id: "serial-tag",
  title: "SerialTag",
  family: "display",
  source: "renderer/components/common/SerialTag.tsx",
  exports: ["SerialTag", "SerialTagProps"],
  purpose: "An inventory tag for a project's serial: the code (DT) on an accent block joined to the number (0023) on an outlined block. With onCopy it is a button that copies the serial.",
  useFor: [
    "A project's serial on its card header, a table row and the project page.",
    "The sm size in a dense row or header; the md size on the project page.",
  ],
  notFor: [
    "A tag the owner writes: use Badge variant tag.",
    "A decorative file number such as PO-0123-4567-89AB: use the HazardBand label or plain text.",
  ],
  snippet: "<SerialTag serial={p.serial} onCopy={() => a.copySerial(p.id)} />\n<SerialTag serial=\"DT-0023\" size=\"md\" />",
  specimens: [
    {
      label: "Sizes sm and md",
      render: () => (
        <div className="styleguide-row">
          <SerialTag serial="DT-0023" />
          <SerialTag serial="DT-0023" size="md" />
        </div>
      ),
    },
    {
      label: "Copy button",
      render: () => (
        <div className="styleguide-row">
          <SerialTag serial="DT-0023" onCopy={noop} />
          <SerialTag serial="DT-0023" size="md" onCopy={noop} />
        </div>
      ),
    },
    {
      label: "Other codes",
      render: () => (
        <div className="styleguide-row">
          <SerialTag serial="FR-0101" />
          <SerialTag serial="XX-0007" />
          <SerialTag serial="DT-12345" />
        </div>
      ),
    },
  ],
  notes: [
    "The serial comes from the project view (serial, such as DT-0023); splitSerial in graphicsModel.ts splits it at the last dash.",
    "Hover on the copy button outlines the number block in the accent; there is no motion. The focus ring is the shared one.",
    "Styles are in renderer/styles/graphics.css (serial-tag).",
  ],
} satisfies CatalogueEntry;
