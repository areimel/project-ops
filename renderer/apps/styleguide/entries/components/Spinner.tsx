import { Button } from "../../../../components/common/Button";
import { Spinner } from "../../../../components/common/Spinner";
import type { CatalogueEntry } from "../../types";

export const entry = {
  id: "spinner",
  title: "Spinner",
  family: "feedback",
  source: "renderer/components/common/Spinner.tsx",
  exports: ["Spinner"],
  purpose: "A segment bar of four accent blocks that light up in turn; it shows work is under way and the screen cannot show a result yet. It has a required label, which is read to screen readers. It is the only looping motion in the app.",
  useFor: [
    "Whole-screen loading: the projects grid, the dashboard and a lazy screen while it loads.",
    "A scan in progress beside its control, in the Rescan actions and the projects toolbar.",
  ],
  notFor: [
    "A load that has a known length or a percentage: a bar would say how far it has got, a spinner cannot.",
    "A save or a click that finishes at once: show the result or a toast.",
    "Decoration in an empty state: use an Icon.",
  ],
  snippet: "<Spinner label=\"Scanning\" />\n<Button variant=\"quiet\" disabled aria-busy>{scanning && <Spinner label=\"Scanning\" />}Scanning</Button>",
  specimens: [
    {
      label: "Default",
      render: () => (
        <div className="styleguide-row">
          <Spinner label="Loading projects" />
        </div>
      ),
    },
    {
      label: "Beside text",
      render: () => (
        <div className="styleguide-row">
          <Spinner label="Scanning" />
          <span className="styleguide-muted">Scanning the scan folders</span>
        </div>
      ),
    },
    {
      label: "In a button",
      render: () => (
        <div className="styleguide-row">
          <Button variant="quiet" disabled aria-busy>
            <Spinner label="Scanning" />
            Scanning
          </Button>
        </div>
      ),
    },
    {
      label: "Loading a screen", wide: true,
      render: () => (
        <div className="styleguide-row">
          <Spinner label="Loading the dashboard" />
          <Spinner label="Loading Settings" />
        </div>
      ),
    },
  ],
  notes: [
    "Each block is 6 by 12 pixels. The projects toolbar halves it by setting --spinner-seg to 3px in its own stylesheet; there is no size prop. With reduced motion the blocks stop at stepped opacities.",
  ],
} satisfies CatalogueEntry;
