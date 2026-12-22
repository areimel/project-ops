import { PinnedSlider } from "../../../projects/PinnedSlider";
import { FIXTURE_NOW, NOOP_CARD_ACTIONS, PROJECTS } from "../../fixtures";
import type { CatalogueEntry } from "../../types";

export const entry = {
  id: "pinned-slider",
  title: "Pinned slider",
  family: "patterns",
  source: "renderer/apps/projects/PinnedSlider.tsx",
  exports: ["PinnedSlider"],
  purpose: "The pinned projects in one row of large cards, with previous and next buttons. It sits above the Projects screen's search bar and grid, and it is the Pinned section of the dashboard. The row is a Swiper slider: a drag, a sideways swipe or the buttons move it, and a vertical wheel still scrolls the page.",
  useFor: [
    "The pinned projects on the Projects screen, above the search bar. The row ignores the search, the sort and the filters.",
    "The Pinned section of the dashboard, with the All projects link at the end of the head.",
  ],
  notFor: [
    "A list that a search or a filter should narrow: use ProjectGrid or ProjectTable.",
    "Projects at a size other than large: the slider always draws the large card.",
  ],
  snippet: "<PinnedSlider projects={pinned} now={now} actions={actions}\n  openTasks={openTasksByProjectId} selected={selectedId}\n  end={<Button variant=\"link\" onClick={allProjects}>All projects</Button>} />\n// pinned: the pinned projects by name, from pinnedTiles(projects) in projectsModel.ts; renders nothing for an empty list",
  specimens: [
    {
      label: "Several pinned projects, with the buttons", wide: true,
      render: () => <PinnedSlider projects={[PROJECTS.pinned, PROJECTS.dirty, PROJECTS.noGit]} now={FIXTURE_NOW} actions={NOOP_CARD_ACTIONS} />,
    },
    {
      label: "One pinned project", wide: true,
      render: () => <PinnedSlider projects={[PROJECTS.pinned]} now={FIXTURE_NOW} actions={NOOP_CARD_ACTIONS} />,
    },
  ],
  notes: [
    "Props: projects (the pinned ones, in the order to show), now, actions (one stable CardActions object), openTasks (per project id), selected (slides to that card at once; it does not move the row when the list changes), and end (content before the buttons, the dashboard's All projects link).",
    "The previous and next buttons are hidden when every card fits. At either end they are aria-disabled rather than disabled, so keyboard focus stays on them.",
    "The list keeps its semantics: a ul with one li per card, and no live region. The cards are ProjectCard with as=\"div\" inside each li. Reduced motion makes the slide instant.",
    "Swiper is imported only by PinnedSlider.tsx. Its forceToAxis setting means a vertical wheel scrolls the page, while a sideways swipe moves the row.",
  ],
} satisfies CatalogueEntry;
