import { ProjectGrid } from "../../../projects/ProjectGrid";
import { FIXTURE_NOW, NOOP_CARD_ACTIONS, PROJECTS } from "../../fixtures";
import type { CatalogueEntry } from "../../types";

type Project = (typeof PROJECTS.pinned);

const grid = (label: string, list: Project[], size: "sm" | "md" | "lg" = "md", selectedId?: string, openTasks?: ReadonlyMap<string, number>) => (
  <ProjectGrid projects={list} size={size} label={label} now={FIXTURE_NOW} actions={NOOP_CARD_ACTIONS} selected={selectedId} openTasks={openTasks} />
);

export const entry = {
  id: "project-card",
  title: "Project card",
  family: "patterns",
  source: "renderer/apps/projects/ProjectCard.tsx",
  exports: ["ProjectCard", "CardActions", "ProjectGrid", "CardSize"],
  purpose: "One project, wherever a project is listed: the Projects grid and the dashboard's Pinned and Recent lists. Category, status, name, description, tags, trait rows and the buttons that open it. It comes in three sizes (small, medium, large) and is the only project card in the app. ProjectGrid lays out a list of them at one size.",
  useFor: [
    "Listing projects in the Projects grid or on the dashboard: ProjectGrid, with one size for the whole grid.",
    "Small (sm): the compact card, the one-size card the app had before sizes. Use it when many projects must fit on screen.",
    "Medium (md, the default): the same facts as small, roomier, with the full description and every tag. The size of the Projects grid and the dashboard's lists unless the owner picks another.",
    "Large (lg): the file-plate card with site rows, open tasks and a 12-week activity strip. The Pinned slider on the Projects screen and on the dashboard always uses it, to set pinned projects apart. It also takes the open buttons in full (Editor, Terminal, Folder).",
    "Showing a missing folder (muted, open buttons disabled) or an archived project (muted) without extra code.",
  ],
  notFor: [
    "The full page of one project: use the dossier (ProjectDossier).",
    "A card for something that is not a project: compose Card, CardHeader, CardBody and CardFooter.",
    "A dense list of many projects with sortable columns: ProjectTable (see the Project table sheet).",
  ],
  snippet: "<ProjectGrid projects={list} size=\"md\" label={label}\n  now={now} actions={actions} selected={selectedId}\n  openTasks={openTasksByProjectId} />\n// Or one card: <ProjectCard project={p} size=\"lg\" openTasks={3}\n//   selected={false} now={now} actions={actions} />\n// actions: one stable CardActions object, addressed by project id\n// now: a timestamp passed in, so relative times agree across cards",
  specimens: [
    { label: "Small: compact, the card as it was before sizes", wide: true, render: () => grid("Projects, small", [PROJECTS.pinned, PROJECTS.dirty, PROJECTS.noGit], "sm") },
    { label: "Medium: the default grid size", wide: true, render: () => grid("Projects, medium", [PROJECTS.dirty, PROJECTS.noGit, PROJECTS.paused], "md") },
    {
      label: "Large: site rows, open tasks and activity", wide: true,
      render: () => grid("Projects, large", [PROJECTS.pinned], "lg", undefined, new Map([[PROJECTS.pinned.id, 3]])),
    },
    { label: "Medium: paused, archived and missing folder", wide: true, render: () => grid("Projects, missing", [PROJECTS.paused, PROJECTS.archived, PROJECTS.missing], "md") },
    { label: "Medium, selected: the card revealed from the project page", wide: true, render: () => grid("Projects, selected", [PROJECTS.manual, PROJECTS.dirty], "md", PROJECTS.manual.id) },
  ],
  notes: [
    "Sizes: sm, md (default) and lg, set on the card as a class (projects-card-sm, -md, -lg) and on the grid as projects-grid-sm, -md, -lg. cardSections(size) in cardModel.ts decides what each size shows; the CSS sets the per-size tokens (minimum column, name size, description lines).",
    "Small shows up to 6 tags and a 3-line description. Medium shows up to 12 tags and a 6-line description, and the same trait rows. Large adds a hazard edge, a barcode and a two-column body from 580 px of card width: identity on the left; on the right the site rows (client, hosting, launch date), the open task count (a button that opens the project page), and a 12-week activity strip. The right column only shows rows that have data.",
    "Pinned projects are always large: the Pinned slider (see the Pinned slider sheet) draws them so on the Projects screen and on the dashboard, whatever size the owner picked for the grid. The Projects grid and the slider pass openTasks per project id (from useTasks), so the large card can show the count; a card without it shows no task row.",
    "Anatomy, top to bottom: CardHeader with the category as a button (filters by it) and the StatusDot; the name as a button that opens the project page, with a pin icon when pinned; the description; tags as tag Badges; trait rows; footer.",
    "Trait rows come from traitRows in cardModel.ts: Branch and Last commit (GitRows), or one Git: None row when the folder is not a repository, then Stack when set, Folder, and Links when set.",
    "Footer: OpenActions (a labelled Editor button, terminal and folder as icon buttons), copy path, then pin and edit pushed to the end. A missing folder disables the three open buttons, and the status light says Folder missing.",
    "ProjectGrid puts the card-grid, projects-grid and size classes on its list and sets the cards' parent to a ul. Its styles are in projectCard.css, imported by the module, so any screen gets them. Specimens use the real grid, so the cards take the width they have on the screen.",
    "Actions are addressed by project id (CardActions), so one object serves every card and the memo stays effective. useProjectActions builds it: the Projects screen passes its live filters; the dashboard passes a filter that updates the stored view (viewStore.ts) and goes to the Projects screen, and its show goes to the project page.",
    "Edit opens the shared edit dialog from useProjectEditor, on whichever screen the card is.",
  ],
} satisfies CatalogueEntry;
