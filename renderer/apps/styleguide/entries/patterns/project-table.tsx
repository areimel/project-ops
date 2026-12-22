import { useState } from "react";
import { ProjectTable } from "../../../projects/ProjectTable";
import { sortProjects, type SortKey } from "../../../projects/projectsModel";
import { FIXTURE_NOW, NOOP_CARD_ACTIONS, PROJECTS } from "../../fixtures";
import type { CatalogueEntry } from "../../types";

const ALL = Object.values(PROJECTS);

/** A hook lives here, not in a render function: the header clicks set the sort, and the rows follow it. */
function Table() {
  const [sort, setSort] = useState<SortKey>("name");
  return (
    <ProjectTable projects={sortProjects(ALL, sort)} label="Projects, table" selected={null} now={FIXTURE_NOW}
      actions={NOOP_CARD_ACTIONS} sort={sort} onSort={setSort} />
  );
}

export const entry = {
  id: "project-table",
  title: "Project table",
  family: "patterns",
  source: "renderer/apps/projects/ProjectTable.tsx",
  exports: ["ProjectTable"],
  purpose: "The dense layout of the Projects grid: one row per project in a real table with a sticky header, for owners who scan many projects at once. Status, name, category, tags, stack, branch, last commit and the actions. Clicking the Name or Last commit header sets the sort, and the header shows which column sorts and which way (aria-sort).",
  useFor: [
    "The Projects screen's Table layout (the layout switch in the toolbar) for every project that is not pinned. Pinned projects are in the Pinned slider above the search bar, not in the table.",
    "Comparing projects by last commit or by name: the two sortable headers.",
  ],
  notFor: [
    "The card layouts (small, medium, large): use ProjectGrid and ProjectCard (see the Project card sheet).",
    "A table of anything that is not a project: this one reuses the project row's model and parts; build a plain table with the common classes.",
  ],
  snippet: "<ProjectTable projects={sortProjects(others, sort)} label={label}\n  selected={selectedId} now={now} actions={actions}\n  sort={sort} onSort={setSort} />\n// sort: a SortKey from projectsModel.ts; the parent sorts the rows, the table only reports the header click",
  specimens: [
    {
      label: "Sorted by name (click a header to sort)", wide: true,
      render: () => <Table />,
    },
  ],
  notes: [
    "The table does not sort its rows: the parent passes them in order and keeps the sort (sortProjects in projectsModel.ts). The sheet's Table keeps the sort in its own state, so clicking Name or Last commit re-orders the rows live.",
    "Name sorts A to Z; Last commit sorts newest first. Other sort keys (added, edited) are not in the table's headers; they are set from the toolbar's Sort control.",
    "Rows reuse the card's model and parts (cardStatus, gitInfo, DirtyMark, NoneText, OpenActions), so a row shows the same status and git facts as a card. Tags are capped at three per row.",
    "The table scrolls inside its own wrapper (projects-table-wrap), with the header kept in view.",
  ],
} satisfies CatalogueEntry;
