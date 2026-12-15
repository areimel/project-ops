import type { ReactNode } from "react";
import type { ResourceLinkView } from "../../../shared/resources/links";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { Icon } from "../../components/common/Icon";
import { IconButton } from "../../components/common/IconButton";
import { MosaicCell } from "../../components/common/Mosaic";
import "./links.css";
import { groupLinks } from "./linksModel";

interface Props {
  links: readonly ResourceLinkView[];
  /** Shown in place of the list when the links could not be loaded. */
  error?: ReactNode;
  full: boolean;
  onOpen(id: string): void;
  onEdit(id: string): void;
  onAdd(): void;
}

/** The owner's links under their group headings. A link opens in the browser; the pencil beside it edits it. */
export function ResourceLinks({ links, error, full, onOpen, onEdit, onAdd }: Props) {
  const groups = groupLinks(links);
  return (
    <MosaicCell label="Resources" end={error ? undefined :
      <Button variant="quiet" icon="plus" disabled={full} title={full ? "The list is full. Remove a link to add another." : undefined}
        onClick={onAdd}>Add link</Button>}>
      {error ? (
        <p className="hint resources-hint">{error}</p>
      ) : groups.length === 0 ? (
        <EmptyState icon="link" title="No links yet" body="Keep the tools you open all the time here: hosting, domains, analytics. They open in your browser." />
      ) : (
        <div className="card-grid resources-links">
          {groups.map((g) => (
            <div key={g.group} className="resources-link-group">
              <h3 className="label resources-link-group-name">{g.group === "" ? "General" : g.group}</h3>
              <ul className="resources-link-list" aria-label={g.group === "" ? "General links" : `${g.group} links`}>
                {g.links.map((l) => (
                  <li key={l.id} className="resources-link">
                    <button type="button" className="resources-link-open" title={l.url} onClick={() => onOpen(l.id)}>
                      <span className="resources-link-name">{l.name}</span><Icon name="external-link" size={12} />
                    </button>
                    <IconButton icon="edit" label={`Edit ${l.name}`} className="resources-link-edit" onClick={() => onEdit(l.id)} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </MosaicCell>
  );
}
