import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { Spinner } from "../../components/common/Spinner";
import { useNow } from "../../hooks/useNow";
import { useAttempt } from "../../hooks/useAttempt";
import { useLatest } from "../../hooks/useLatest";
import { useFeature } from "../../hooks/useFeatures";
import { useTasks } from "../../hooks/useTasks";
import { openTaskCounts } from "../tasks/tasksModel";
import { useProjects, useRoots, useScanState } from "../../hooks/useProjects";
import { useCommandHandlers, useShell, useTitleInfo } from "../../shell/ShellContext";
import { projectCount, scanMessage } from "../../utils/projectText";
import { FilterRail } from "./FilterRail";
import { revealFilters } from "./filterState";
import { ProjectDossier } from "./dossier/ProjectDossier";
import { useProjectActions } from "./useProjectActions";
import { useProjectEditor } from "./useProjectEditor";
import { pinnedTiles, unpinnedProjects } from "./projectsModel";
import { ProjectsBrowser } from "./ProjectsBrowser";
import { useProjectFilters } from "./useProjectFilters";
import "./projects.css";

/** Every project as a card, with a filter rail and a toolbar. */
export default function ProjectsApp() {
  const api = useProjects();
  const { projects, status } = api;
  const roots = useRoots();
  const scanning = useScanState();
  const { route } = useShell();
  const attempt = useAttempt();
  const pinned = useMemo(() => pinnedTiles(projects), [projects]);
  const unpinned = useMemo(() => unpinnedProjects(projects), [projects]);
  const view = useProjectFilters(unpinned);
  const searchRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const scrolledTo = useRef<string | null>(null);
  const now = useNow();
  const { tasks } = useTasks();
  const tasksOn = useFeature("tasks");
  const openCounts = useMemo(() => openTaskCounts(tasks), [tasks]);
  const openTasks = tasksOn ? openCounts : undefined;

  useTitleInfo({ count: status === "ready" ? projectCount(projects.length) : undefined });

  // ---- a deep link opens the project page; a folder just added is focused in the grid ----
  // The router makes a new route object for every navigation, so opening the same project again reopens it.
  useEffect(() => { if (route.view === "app") setProfile(route.recordId ?? null); }, [route]);
  const back = () => { const id = profile; setProfile(null); if (id) setPendingFocus(id); };
  const latestFilters = useLatest(view.filters);
  useEffect(() => {
    if (!pendingFocus || status !== "ready") return;
    const reveal = revealFilters(projects, latestFilters.current, pendingFocus);
    if (!reveal) return; // not there (yet); an unknown id just leaves the grid as it is
    if (reveal !== latestFilters.current) view.setFilters(() => reveal);
    scrolledTo.current = null;
    setSelected(pendingFocus);
    setPendingFocus(null);
  }, [pendingFocus, projects, status]);
  // The grid is unmounted while a dossier shows, so coming back always scrolls (and focuses) the card again.
  useEffect(() => {
    if (profile) { scrolledTo.current = null; return; }
    if (!selected || scrolledTo.current === selected) return;
    const el = document.querySelector(`[data-project-id="${selected}"]`);
    if (!el) return;
    scrolledTo.current = selected;
    el.scrollIntoView({ block: "center" });
    el.querySelector<HTMLElement>(".projects-card-name-text")?.focus({ preventScroll: true });
  }, [selected, view.results, profile]);

  // ---- actions ----
  const editor = useProjectEditor({ api, attempt });
  const actions = useProjectActions({ api, attempt, edit: editor.edit, show: setProfile, filter: view.setFilters });

  const addFolder = () => void attempt(api.addFolder, (r) => {
    if (r) setPendingFocus(r.id);
    return r ? "Project added" : null;
  });
  const addRoot = () => void attempt(roots.add, (r) => (r ? `Added ${r.folder}` : null));
  const rescan = () => { if (!scanning) void attempt(api.scan, scanMessage); };
  useCommandHandlers({
    "projects.search": () => { searchRef.current?.focus(); searchRef.current?.select(); },
    "projects.add-folder": addFolder,
    "projects.rescan": rescan,
    ...(profile ? { "projects.back": back } : {}),
    ...(view.filtered ? { "projects.clear-filters": view.clear } : {}),
  });

  const dialog = editor.dialog;
  if (status === "loading") {
    return <div className="app-root projects projects-center"><Spinner label="Loading projects" /></div>;
  }
  if (status === "error") {
    return (
      <div className="app-root projects projects-center">
        <EmptyState icon="warning-box" title="Projects could not be loaded" body={api.error ?? undefined}
          action={<Button variant="quiet" icon="reload" onClick={() => void api.reload()}>Try again</Button>} />
      </div>
    );
  }
  if (projects.length === 0) {
    return (
      <div className="app-root projects projects-center">
        <EmptyState icon="folder-plus" title="No projects yet"
          body="Add a folder that holds your projects and each one inside it is listed here. Or add a single project folder."
          action={<div className="btn-row projects-empty-actions">
            <Button variant="primary" icon="plus" onClick={addRoot}>Add a scan folder</Button>
            <Button variant="quiet" onClick={addFolder}>Add one folder</Button>
          </div>} />
      </div>
    );
  }

  if (profile) {
    return (
      <div className="app-root projects projects-dossier-root">
        <ProjectDossier project={projects.find((p) => p.id === profile) ?? null} now={now} actions={actions} onBack={back} />
        {dialog}
      </div>
    );
  }

  return (
    <div className="app-root projects">
      <FilterRail facets={view.facets} filters={view.filters} filtered={view.filtered} onChange={view.setFilters} onClear={view.clear} />
      <ProjectsBrowser projects={projects} pinned={pinned} total={unpinned.length} view={view} now={now} actions={actions}
        selected={selected} openTasks={openTasks} searchRef={searchRef} scanning={scanning} onAddFolder={addFolder} onRescan={rescan} />
      {dialog}
    </div>
  );
}
