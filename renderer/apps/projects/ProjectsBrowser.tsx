// The scrolling body of the Projects screen: the pinned row, the bar that stays at the top, then the grid or table.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import type { ProjectView } from "../../../shared/projects/view";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { cx } from "../../utils/cx";
import { prefersReducedMotion } from "../../utils/reducedMotion";
import { ActiveFilters } from "./ActiveFilters";
import { PinnedSlider } from "./PinnedSlider";
import type { CardActions } from "./ProjectCard";
import { ProjectGrid } from "./ProjectGrid";
import { emptyGridText } from "./projectsModel";
import { ProjectsToolbar } from "./ProjectsToolbar";
import { ProjectTable } from "./ProjectTable";
import type { useProjectFilters } from "./useProjectFilters";

interface Props {
  /** Every project, pinned ones included. */
  projects: readonly ProjectView[];
  pinned: readonly ProjectView[];
  /** Unpinned projects, filtered out or not. */
  total: number;
  view: ReturnType<typeof useProjectFilters>;
  now: number;
  actions: CardActions;
  selected: string | null;
  openTasks?: ReadonlyMap<string, number>;
  searchRef: Ref<HTMLInputElement>;
  scanning: boolean;
  onAddFolder(): void;
  onRescan(): void;
}

export function ProjectsBrowser({ projects, pinned, total, view, now, actions, selected, openTasks, searchRef, scanning, onAddFolder, onRescan }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinnedArea = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  // The bar wraps and grows chips, and the table's header and the content's scroll margins sit below it.
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const observer = new ResizeObserver(() => scroller.current?.style.setProperty("--projects-bar-h", `${el.offsetHeight}px`));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A tag or category on a pinned card changes the grid further down, so bring the bar to the top to show it.
  const [toBar, setToBar] = useState(0);
  useLayoutEffect(() => {
    if (toBar === 0) return;
    scroller.current?.scrollTo({ top: pinnedArea.current?.offsetHeight ?? 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [toBar]);
  const pinnedActions = useMemo<CardActions>(() => ({
    ...actions,
    filterTag: (tag) => { actions.filterTag(tag); setToBar((n) => n + 1); },
    filterCategory: (c) => { actions.filterCategory(c); setToBar((n) => n + 1); },
  }), [actions]);

  const label = pinned.length > 0 ? "Other projects" : "Projects";
  const empty = () => {
    if (total === 0) return <EmptyState icon="bookmark" title="Every project is pinned" body="They are all in the Pinned row above." />;
    return (
      <EmptyState icon="search" {...emptyGridText(projects, view.filters)}
        action={<Button variant="quiet" icon="close" onClick={view.clear}>Clear filters</Button>} />
    );
  };

  return (
    <div className="projects-main" ref={scroller}>
      <div className={cx("projects-content", view.layout === "table" && view.results.length > 0 && "is-table")}>
        {pinned.length > 0 && (
          <div className="projects-pinned-area" ref={pinnedArea}>
            <PinnedSlider projects={pinned} now={now} actions={pinnedActions} selected={selected} openTasks={openTasks} />
          </div>
        )}
        <div className="projects-bar" ref={bar}>
          <ProjectsToolbar query={view.filters.query} onQuery={(q) => view.setFilters((f) => ({ ...f, query: q }))} searchRef={searchRef}
            sort={view.sort} onSort={view.setSort} layout={view.layout} onLayout={view.setLayout} shown={view.results.length} total={total}
            scanning={scanning} onAddFolder={onAddFolder} onRescan={onRescan} />
          <ActiveFilters filters={view.filters} onChange={view.setFilters} onClear={view.clear} />
        </div>
        <div className={cx("projects-results", view.filtered && "is-filtered")}>
          {view.results.length === 0 ? empty()
          : view.layout === "table"
            ? <ProjectTable projects={view.results} label={label} selected={selected} now={now} actions={actions} sort={view.sort} onSort={view.setSort} />
            : <ProjectGrid projects={view.results} size={view.layout} label={label} now={now} actions={actions} selected={selected} openTasks={openTasks} />}
        </div>
      </div>
    </div>
  );
}
