import { useMemo } from "react";
import { Button } from "../../components/common/Button";
import { Mosaic } from "../../components/common/Mosaic";
import { EmptyState } from "../../components/common/EmptyState";
import { SectionHead } from "../../components/common/SectionHead";
import { Spinner } from "../../components/common/Spinner";
import { useAttempt } from "../../hooks/useAttempt";
import { useRoots, useScanState } from "../../hooks/useProjectRoots";
import { useProjects } from "../../hooks/useProjects";
import { useFeatureFlags } from "../../hooks/useFeatures";
import { useTasks } from "../../hooks/useTasks";
import { useNow } from "../../hooks/useNow";
import { useResourceLinks } from "../../hooks/useResourceLinks";
import { useShell, useTitleInfo } from "../../shell/ShellContext";
import { openTaskCounts } from "../tasks/tasksModel";
import { openTasksBoard } from "../tasks/tasksViewStore";
import { PinnedSlider } from "../projects/PinnedSlider";
import { pinnedTiles } from "../projects/projectsModel";
import { useProjectActions } from "../projects/useProjectActions";
import { useProjectEditor } from "../projects/useProjectEditor";
import { updateStoredFilters } from "../projects/viewStore";
import { scanMessage } from "../../utils/projectText";
import { AttentionPanel } from "./AttentionPanel";
import { BreakdownPanel } from "./BreakdownPanel";
import { breakdown, breakdownFilter, commitCalendar, lastScanAt, latestEvents, launchSchedule, statusCounts, statusLine, UNSORTED_FILTER } from "./intelModel";
import { LaunchesPanel } from "./LaunchesPanel";
import { RecentLedger } from "./RecentLedger";
import { ResourcesTeaser } from "./ResourcesTeaser";
import { RESOURCES_APP_ID } from "../resources/resourcesModel";
import { NewsPreview } from "../resources/news/NewsPreview";
import { openNewsSection } from "../resources/news/openNews";
import { useAttention } from "./useAttention";
import { SituationBoard } from "./plate/SituationBoard";
import { TaskFeed } from "./plate/TaskFeed";
import "./dashboard.css";

const PROJECTS_APP = "projects";

/** The home screen: the situation board, attention and launches, pinned projects, recent projects and links, then breakdowns. */
export default function DashboardApp() {
  const api = useProjects();
  const res = useResourceLinks();
  const { navigate, openUpdate } = useShell();
  const attempt = useAttempt();
  const f = useFeatureFlags();
  const { tasks } = useTasks();
  const { roots } = useRoots();
  const scanning = useScanState();
  const { projects, status } = api;
  const now = useNow([projects]);
  const pinned = useMemo(() => pinnedTiles(projects), [projects]);
  const openCounts = useMemo(() => openTaskCounts(tasks), [tasks]);
  const openTasks = f.tasks ? openCounts : undefined;
  const counts = useMemo(() => statusCounts(projects), [projects]);
  const lastScan = useMemo(() => lastScanAt(projects), [projects]);
  const { attention, taskStats } = useAttention(now);
  const calendar = useMemo(() => commitCalendar(projects, now), [projects, now]);
  const events = useMemo(() => latestEvents(projects, now), [projects, now]);
  const schedule = useMemo(() => launchSchedule(projects, now), [projects, now]);
  const stacks = useMemo(() => breakdown(projects, "stack"), [projects]);
  const categories = useMemo(() => breakdown(projects, "category"), [projects]);

  useTitleInfo({ count: status === "ready" && pinned.length > 0 ? `${pinned.length} pinned` : undefined });

  const editor = useProjectEditor({ api, attempt });
  // The card is the Projects grid's own: its page and its tag and category filters live on the Projects screen.
  const actions = useProjectActions({
    api, attempt, edit: editor.edit,
    show: (id) => navigate({ type: "open", appId: PROJECTS_APP, recordId: id }),
    filter: (update) => { updateStoredFilters(update); navigate({ type: "open", appId: PROJECTS_APP }); },
  });
  const allProjects = () => navigate({ type: "open", appId: PROJECTS_APP });
  const rescan = () => { if (!scanning) void attempt(api.scan, scanMessage); };
  // Like the unsorted row: clear the board's stored filters first, so the overdue tasks are not filtered away.
  const onTasks = () => openTasksBoard(navigate);
  const onResources = () => navigate({ type: "open", appId: RESOURCES_APP_ID });
  const onNews = () => openNewsSection(navigate);
  const onUnsorted = () => { updateStoredFilters(UNSORTED_FILTER); allProjects(); };
  const onSelect = (kind: "stack" | "category") => (id: string) => {
    const update = breakdownFilter(kind, id);
    if (update) { updateStoredFilters(update); allProjects(); }
  };
  const show = (id: string) => actions.show(id);

  if (status === "loading") {
    return <div className="app-root dashboard dashboard-center"><Spinner label="Loading the dashboard" /></div>;
  }

  const hasProjects = status === "ready" && projects.length > 0;
  const news = f.news ? <NewsPreview span={4} narrowSpan={12} onOpenNews={onNews} /> : null;
  const resources = f.resources ? (
    <ResourcesTeaser span={4} narrowSpan={12} links={res.links} onOpen={(id) => void attempt(() => res.open(id))} onOpenResources={onResources}
      error={res.status === "error" ? <>Your links could not be loaded: {res.error} <Button variant="link" onClick={() => void res.reload()}>Try again</Button></> : undefined} />
  ) : null;
  const main = status === "error" ? (
    <EmptyState icon="warning-box" title="Projects could not be loaded" body={api.error ?? undefined}
      action={<Button variant="quiet" icon="reload" onClick={() => void api.reload()}>Try again</Button>} />
  ) : !hasProjects ? (<>
    <EmptyState icon="dashboard" title="No projects yet"
      body="Add a folder of projects on the Projects screen. The ones you pin and the ones you open will show up here."
      action={<Button variant="primary" onClick={allProjects}>Go to Projects</Button>} />
    {(f.tasks || news || resources) && (
      <Mosaic aria-label="Tasks and resources">
        {f.tasks && <TaskFeed span={4} narrowSpan={12} />}
        {news}
        {resources}
      </Mosaic>
    )}
  </>) : (<>
    <SituationBoard counts={counts} roots={roots.length} lastScan={lastScan} now={now} scanning={scanning} onRescan={rescan} tasks={f.tasks ? taskStats : null}
      line={statusLine(attention, schedule.upcoming)} calendar={calendar} events={events} onShow={show} />
    <Mosaic aria-label="Attention and launches">
      <AttentionPanel items={attention} span={6} narrowSpan={12} onShow={show} onUnsorted={onUnsorted} onTasks={onTasks} onResources={onResources} onNews={onNews} onUpdate={openUpdate} />
      <LaunchesPanel schedule={schedule} span={6} narrowSpan={12} onShow={show} />
    </Mosaic>
    {pinned.length > 0 ? (
      <PinnedSlider projects={pinned} now={now} actions={actions} openTasks={openTasks}
        end={<Button variant="link" onClick={allProjects}>All projects</Button>} />
    ) : (
      <section className="dashboard-section" aria-label="Pinned">
        <SectionHead title="Pinned" end={<Button variant="link" onClick={allProjects}>All projects</Button>} />
        <p className="hint dashboard-hint">Nothing is pinned. Pin a project on the Projects screen to keep it here.</p>
      </section>
    )}
    <Mosaic aria-label="Recent and resources">
      <RecentLedger projects={projects} now={now} actions={actions} span={4} narrowSpan={12} />
      {news}
      {resources}
    </Mosaic>
    <Mosaic aria-label="Breakdowns">
      <BreakdownPanel kind="stack" span={6} narrowSpan={6} rows={stacks} onSelect={onSelect("stack")} />
      <BreakdownPanel kind="category" span={6} narrowSpan={6} rows={categories} onSelect={onSelect("category")} />
    </Mosaic>
  </>);

  return (
    <div className="app-root dashboard">
      <div className="dashboard-page">{main}</div>
      {editor.dialog}
    </div>
  );
}
