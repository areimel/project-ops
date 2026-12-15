// The condensed layout: one row per project in a real table. Sorting reuses the grid's sort keys.
import { memo } from "react";
import type { ProjectView } from "../../../shared/projects/view";
import { Badge } from "../../components/common/Badge";
import { Icon } from "../../components/common/Icon";
import { IconButton } from "../../components/common/IconButton";
import { SerialTag } from "../../components/common/SerialTag";
import { StatusDot } from "../../components/common/StatusDot";
import { cx } from "../../utils/cx";
import { capList, cardCategory, cardMuted, cardStatus, gitInfo, lastCommitTitle, stackLabel } from "./cardModel";
import type { CardActions } from "./ProjectCard";
import { DirtyMark, NoneText, OpenActions } from "./ProjectParts";
import { relativeTime, type SortKey } from "./projectsModel";
import "./projectTable.css";

const TAG_CAP = 3;

interface Props {
  projects: readonly ProjectView[];
  selected: string | null;
  now: number;
  actions: CardActions;
  sort: SortKey;
  onSort(s: SortKey): void;
  label: string;
}

/** Name sorts A to Z; last commit sorts newest first. */
const DIRECTION: Partial<Record<SortKey, "ascending" | "descending">> = { name: "ascending", lastCommit: "descending" };

interface HeadProps { sortKey: SortKey; sort: SortKey; onSort(s: SortKey): void; children: string }

function SortHead({ sortKey, sort, onSort, children }: HeadProps) {
  const active = sort === sortKey;
  return (
    <th scope="col" className={cx("label", `projects-table-col-${sortKey}`)} aria-sort={active ? DIRECTION[sortKey] : "none"}>
      <button type="button" className={cx("projects-table-sort", active && "is-active")} title={`Sort by ${children.toLowerCase()}`}
        onClick={() => onSort(sortKey)}>
        {children}{active && <Icon name="sort" size={12} />}
      </button>
    </th>
  );
}

interface RowProps { project: ProjectView; selected: boolean; now: number; actions: CardActions }

function RowImpl({ project: p, selected, now, actions: a }: RowProps) {
  const status = cardStatus(p);
  const tags = capList(p.tags, TAG_CAP);
  const git = gitInfo(p);
  return (
    <tr className={cx("projects-table-row", cardMuted(p) && "is-muted", selected && "is-selected")} data-project-id={p.id}>
      <td className="projects-table-status"><StatusDot tone={status.tone} hideLabel>{status.label}</StatusDot></td>
      <td className="projects-table-serial"><SerialTag serial={p.serial} onCopy={() => a.copySerial(p.id)} /></td>
      <td className="projects-table-name-cell">
        {p.pinned && <span className="projects-card-pin" title="Pinned"><Icon name="bookmark" size={14} /><span className="visually-hidden">Pinned: </span></span>}
        <button type="button" className="projects-card-name-text projects-table-name" title={p.description ? `${p.name}: ${p.description}` : p.name}
          onClick={() => a.show(p.id)}>{p.name}</button>
      </td>
      <td className="projects-table-text">
        <button type="button" className="projects-table-cat" title={`Show ${cardCategory(p)} only`}
          onClick={() => a.filterCategory(p.category)}>{cardCategory(p)}</button>
      </td>
      <td className="projects-table-tags">
        {tags.shown.map((t) => <Badge key={t} variant="tag" title={`Show only ${t}`} onClick={() => a.filterTag(t)}>{t}</Badge>)}
        {tags.more > 0 && <span className="label text-muted" title={p.tags.slice(TAG_CAP).join(", ")}>+{tags.more}</span>}
      </td>
      <td className="projects-table-text projects-table-stack" title={p.stack.map(stackLabel).join(", ")}>{p.stack.map(stackLabel).join(", ")}</td>
      <td className="projects-table-text">
        {git === "none" ? <NoneText /> : <>{p.branch}{p.dirty && <DirtyMark />}</>}
      </td>
      <td className="projects-table-text" title={lastCommitTitle(p)}>
        {git === "read" ? relativeTime(p.lastCommitAt, now) : <NoneText>{git === "none" ? "None" : "Unknown"}</NoneText>}
      </td>
      <td className="projects-table-actions">
        <OpenActions project={p} labels="none" onOpen={(t) => a.open(p.id, t)} />
        <IconButton icon="bookmark" label="Pin to the top" aria-pressed={p.pinned} onClick={() => a.togglePin(p.id)} />
        <IconButton icon="edit" label="Edit project" onClick={() => a.edit(p.id)} />
      </td>
    </tr>
  );
}

const Row = memo(RowImpl);

export function ProjectTable({ projects, selected, now, actions, sort, onSort, label }: Props) {
  return (
    <div className="projects-table-wrap">
      <table className="projects-table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col" className="projects-table-status label"><span className="visually-hidden">Status</span></th>
            <th scope="col" className="label">Serial</th>
            <SortHead sortKey="name" sort={sort} onSort={onSort}>Name</SortHead>
            <th scope="col" className="label">Category</th>
            <th scope="col" className="label">Tags</th>
            <th scope="col" className="label">Stack</th>
            <th scope="col" className="label">Branch</th>
            <SortHead sortKey="lastCommit" sort={sort} onSort={onSort}>Last commit</SortHead>
            <th scope="col" className="label"><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => <Row key={p.id} project={p} selected={selected === p.id} now={now} actions={actions} />)}
        </tbody>
      </table>
    </div>
  );
}
