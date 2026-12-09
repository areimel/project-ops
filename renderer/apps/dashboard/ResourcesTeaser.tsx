import type { ReactNode } from "react";
import type { ResourceLinkView } from "../../../shared/resources/links";
import { Button } from "../../components/common/Button";
import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import { groupLinks } from "../resources/linksModel";
import { PanelHint, type PanelSpan } from "./PanelParts";
import "./panels.css";

const CAP = 6;

interface Props extends PanelSpan {
  links: readonly ResourceLinkView[];
  /** Shown in place of the list when the links could not be loaded. */
  error?: ReactNode;
  onOpen(id: string): void;
  onOpenResources(): void;
}

/** The first links, in the Resources screen's order, each opening in the browser; the rest are one click away. */
export function ResourcesTeaser({ links, error, onOpen, onOpenResources, span, narrowSpan }: Props) {
  const flat = groupLinks(links).flatMap((g) => g.links.map((l) => ({ link: l, group: g.group })));
  const shown = flat.slice(0, CAP);
  const more = flat.length - shown.length;
  return (
    <MosaicCell label="Resources" end={<Button variant="quiet" onClick={onOpenResources}>Open resources</Button>} span={span} narrowSpan={narrowSpan}>
      {error ? (
        <PanelHint>{error}</PanelHint>
      ) : flat.length === 0 ? (
        <PanelHint>No links yet. Keep the tools you open all the time on the Resources screen.</PanelHint>
      ) : (
        <>
          <Ledger ariaLabel="Resource links">
            {shown.map(({ link, group }) => (
              <LedgerRow key={link.id} title={link.name} onTitle={() => onOpen(link.id)}
                meta={group === "" ? "General" : group} />
            ))}
          </Ledger>
          {more > 0 && <PanelHint>+{more} more</PanelHint>}
        </>
      )}
    </MosaicCell>
  );
}
