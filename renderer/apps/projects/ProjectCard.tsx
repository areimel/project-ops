import { memo, type CSSProperties } from "react";
import type { OpenTarget, ProjectLinkKey } from "../../../shared/projects/record";
import type { ProjectView } from "../../../shared/projects/view";
import { Badge } from "../../components/common/Badge";
import { Card, CardBody, CardFooter, CardHeader } from "../../components/common/Card";
import { Icon } from "../../components/common/Icon";
import { IconButton } from "../../components/common/IconButton";
import { KeyValue, KeyValueList } from "../../components/common/KeyValue";
import { StatusDot } from "../../components/common/StatusDot";
import { HazardBand } from "../../components/common/Graphics";
import { SerialTag } from "../../components/common/SerialTag";
import { capList, cardCategory, cardMuted, cardSections, cardStatus, splitFolder, traitRows, type CardSize } from "./cardModel";
import { ProjectCardDetails, hasCardDetails } from "./ProjectCardDetails";
import { GitRows, NoneText, OpenActions, ProjectLinks, StackName } from "./ProjectParts";
import "./projectCard.css";

/** Everything a card can ask for, addressed by project id so one stable object serves every card. */
export interface CardActions {
  open(id: string, target: OpenTarget): void;
  openLink(id: string, key: ProjectLinkKey): void;
  copyPath(id: string): void;
  copySerial(id: string): void;
  togglePin(id: string): void;
  edit(id: string): void;
  show(id: string): void;
  refresh(id: string): void;
  filterTag(tag: string): void;
  filterCategory(category: string): void;
}

interface Props {
  project: ProjectView;
  selected: boolean;
  now: number;
  actions: CardActions;
  /** Default "md". "sm" is the compact card, "lg" the file-plate card with details. */
  size?: CardSize;
  /** Open tasks of this project; shown on the large card. */
  openTasks?: number;
  /** Default "li"; "div" where the card sits inside a list item (the pinned slider). */
  as?: "li" | "div";
}

function ProjectCardImpl({ project: p, selected, now, actions: a, size = "md", openTasks, as = "li" }: Props) {
  const sec = cardSections(size);
  const large = size === "lg";
  const status = cardStatus(p);
  const tags = sec.tagCap === null ? { shown: p.tags, more: 0 } : capList(p.tags, sec.tagCap);
  const category = cardCategory(p);
  const folder = splitFolder(p.folder);
  const rows = new Set(traitRows(p));

  const details = large && sec.details && hasCardDetails(p, openTasks);
  const identity = (
    <>
      <h3 className="projects-card-name" title={p.name}>
        {p.pinned && <span className="projects-card-pin" title="Pinned"><Icon name="bookmark" size={14} /><span className="visually-hidden">Pinned: </span></span>}
        <button type="button" className="projects-card-name-text" title="Open project page" onClick={() => a.show(p.id)}>{p.name}</button>
      </h3>
      {p.description && <p className="projects-card-desc" title={p.description}>{p.description}</p>}
      {p.tags.length > 0 && (
        <div className="chip-row projects-card-chips">
          {tags.shown.map((t) => (
            <Badge key={t} variant="tag" title={`Show only ${t}`} onClick={() => a.filterTag(t)}>{t}</Badge>
          ))}
          {tags.more > 0 && <span className="projects-card-more label" title={p.tags.slice(sec.tagCap ?? 0).join(", ")}>+{tags.more}</span>}
        </div>
      )}
    </>
  );
  const descStyle = { "--desc-lines": sec.descLines ?? "none" } as CSSProperties;

  return (
    <Card as={as} role={as === "div" ? "group" : undefined} className={`projects-card projects-card-${size}`} style={descStyle} muted={cardMuted(p)} selected={selected} data-project-id={p.id} aria-label={p.name}>
      {large && <HazardBand className="projects-card-hazard" />}
      <CardHeader
        start={<button type="button" className="projects-card-cat" title={`Show ${category} only`}
          onClick={() => a.filterCategory(p.category)}>{category}</button>}
        end={<>
          <SerialTag serial={p.serial} onCopy={() => a.copySerial(p.id)} />
          <StatusDot tone={status.tone}>{status.label}</StatusDot>
        </>} />

      <CardBody className="projects-card-body">
        {large ? (
          <div className={details ? "projects-card-cols" : "projects-card-cols is-single"}>
            <div className="projects-card-identity">{identity}</div>
            {details && <ProjectCardDetails project={p} now={now} openTasks={openTasks} onShow={() => a.show(p.id)} />}
          </div>
        ) : identity}

        <KeyValueList className="projects-card-traits">
          {rows.has("git") && (
            <KeyValue label="Git" title="Not a git repository."><NoneText /></KeyValue>
          )}
          {rows.has("branch") && <GitRows project={p} now={now} />}
          {rows.has("stack") && <KeyValue label="Stack">{p.stack.map((id, i) => <span key={id}>{i > 0 && ", "}<StackName id={id} /></span>)}</KeyValue>}
          <KeyValue label="Folder" title={p.folder}>
            <span className="projects-path">
              {folder.head && <span className="projects-path-head">{folder.head}</span>}
              <span className="projects-path-tail">{folder.tail}</span>
            </span>
          </KeyValue>
          {rows.has("links") && (
            <KeyValue label="Links" title="">
              <ProjectLinks project={p} onOpen={(k) => a.openLink(p.id, k)} />
            </KeyValue>
          )}
        </KeyValueList>
      </CardBody>

      <CardFooter className="projects-card-foot">
        <OpenActions project={p} labels={sec.allOpenButtons ? "all" : "editor"} editorClassName="projects-card-open" onOpen={(t) => a.open(p.id, t)} />
        <IconButton icon="copy" label="Copy path" onClick={() => a.copyPath(p.id)} />
        <span className="projects-card-foot-end">
          <IconButton icon="bookmark" label="Pin to the top" aria-pressed={p.pinned}
            onClick={() => a.togglePin(p.id)} />
          <IconButton icon="edit" label="Edit project" onClick={() => a.edit(p.id)} />
        </span>
      </CardFooter>
    </Card>
  );
}

export const ProjectCard = memo(ProjectCardImpl);
