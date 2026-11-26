import { useEffect, useMemo, useState } from "react";
import { RESOURCE_LIMITS } from "../../../shared/resources/links";
import type { ProjectView } from "../../../shared/projects/view";
import { Button } from "../../components/common/Button";
import { Mosaic } from "../../components/common/Mosaic";
import { EmptyState } from "../../components/common/EmptyState";
import { SectionHead } from "../../components/common/SectionHead";
import { Spinner } from "../../components/common/Spinner";
import { useAttempt } from "../../hooks/useAttempt";
import { useRoots, useScanState } from "../../hooks/useProjectRoots";
import { useProjects } from "../../hooks/useProjects";
import { useResourceLinks } from "../../hooks/useResourceLinks";
import { useCommandHandlers, useShell, useTitleInfo } from "../../shell/ShellContext";
import { ProjectCard } from "../projects/ProjectCard";
import { useProjectActions } from "../projects/useProjectActions";
import { useProjectEditor } from "../projects/useProjectEditor";
import { updateStoredFilters } from "../projects/viewStore";
import { scanMessage } from "../../utils/projectText";
import { ActivityPanel } from "./ActivityPanel";
import { AttentionPanel } from "./AttentionPanel";
import { BreakdownPanel } from "./BreakdownPanel";
import { knownGroups, pinnedTiles } from "./dashboardModel";
import { attentionItems, breakdown, breakdownFilter, commitWeeks, lastScanAt, latestEvents, launchSchedule, statusCounts, statusLine, UNSORTED_FILTER } from "./intelModel";
import { LaunchesPanel } from "./LaunchesPanel";
import { LinkDialog } from "./LinkDialog";
import { NotesPanel } from "./NotesPanel";
import { RecentLedger } from "./RecentLedger";
import { ResourceLinks } from "./ResourceLinks";
import { StatusPlate } from "./StatusPlate";
import "./dashboard.css";

const PROJECTS_APP = "projects";

/** The home screen: a launchpad of pinned and recently opened projects, and the owner's resource links. */
export default function DashboardApp() {
  const api = useProjects();
  const res = useResourceLinks();
  const { navigate, confirm } = useShell();
  const attempt = useAttempt();
  const { roots } = useRoots();
  const scanning = useScanState();
  /** The link dialog: null = closed, "new", or the id of the link being edited. */
  const [dialog, setDialog] = useState<string | null>(null);
  const { projects, status } = api;
  // "As of", relative times and week buckets follow the clock as well as the data: a tick each minute.
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const now = useMemo(() => Date.now(), [projects, tick]);
  const pinned = useMemo(() => pinnedTiles(projects), [projects]);
  const counts = useMemo(() => statusCounts(projects), [projects]);
  const lastScan = useMemo(() => lastScanAt(projects), [projects]);
  const attention = useMemo(() => attentionItems(projects, now), [projects, now]);
  const weeks = useMemo(() => commitWeeks(projects, now), [projects, now]);
  const events = useMemo(() => latestEvents(projects, now), [projects, now]);
  const schedule = useMemo(() => launchSchedule(projects, now), [projects, now]);
  const stacks = useMemo(() => breakdown(projects, "stack"), [projects]);
  const categories = useMemo(() => breakdown(projects, "category"), [projects]);
  const groups = useMemo(() => knownGroups(res.links), [res.links]);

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
  const onUnsorted = () => { updateStoredFilters(UNSORTED_FILTER); allProjects(); };
  const onSelect = (kind: "stack" | "category") => (id: string) => {
    const update = breakdownFilter(kind, id);
    if (update) { updateStoredFilters(update); allProjects(); }
  };
  const show = (id: string) => actions.show(id);

  const full = res.links.length >= RESOURCE_LIMITS.max;
  useCommandHandlers(full ? {} : { "dashboard.add-link": () => setDialog("new") });

  const editing = dialog && dialog !== "new" ? res.links.find((l) => l.id === dialog) ?? null : null;
  const removeLink = async (id: string, name: string) => {
    if (!(await confirm({ title: `Remove ${name}?`, body: "The link is taken off the dashboard.", confirmLabel: "Remove", danger: true }))) return;
    setDialog(null);
    void attempt(() => res.remove(id), "Link removed");
  };

  const cards = (list: readonly ProjectView[], label: string) => (
    <ul className="card-grid projects-grid" aria-label={label}>
      {list.map((p) => <ProjectCard key={p.id} project={p} selected={false} now={now} actions={actions} />)}
    </ul>
  );

  if (status === "loading") {
    return <div className="app-root dashboard dashboard-center"><Spinner label="Loading the dashboard" /></div>;
  }

  return (
    <div className="app-root dashboard">
      <div className="dashboard-page">
        {status === "error" ? (
          <EmptyState icon="warning" title="Projects could not be loaded" body={api.error ?? undefined}
            action={<Button variant="quiet" icon="refresh" onClick={() => void api.reload()}>Try again</Button>} />
        ) : projects.length === 0 ? (<>
          <EmptyState icon="folder" title="No projects yet"
            body="Add a folder of projects on the Projects screen. The ones you pin and the ones you open will show up here."
            action={<Button variant="primary" onClick={allProjects}>Go to Projects</Button>} />
          <Mosaic aria-label="Notes"><NotesPanel narrowSpan={12} /></Mosaic>
        </>) : (<>
          <StatusPlate counts={counts} roots={roots.length} lastScan={lastScan} now={now} scanning={scanning} onRescan={rescan}
            line={statusLine(attention, schedule.upcoming)} />
          <Mosaic aria-label="Attention and activity">
            <AttentionPanel span={7} items={attention} onShow={show} onUnsorted={onUnsorted} />
            <ActivityPanel span={5} weeks={weeks} events={events} now={now} onShow={show} />
          </Mosaic>
          <section className="dashboard-section" aria-label="Pinned">
            <SectionHead title="Pinned" end={<Button variant="link" onClick={allProjects}>All projects</Button>} />
            {pinned.length > 0
              ? cards(pinned, "Pinned projects")
              : <p className="hint dashboard-hint">Nothing is pinned. Pin a project on the Projects screen to keep it here.</p>}
          </section>
          <Mosaic aria-label="Recent, notes, launches and breakdowns">
            <RecentLedger span={7} projects={projects} now={now} actions={actions} />
            <NotesPanel span={5} />
            <LaunchesPanel span={4} narrowSpan={12} schedule={schedule} onShow={show} />
            <BreakdownPanel kind="stack" span={4} narrowSpan={6} rows={stacks} onSelect={onSelect("stack")} />
            <BreakdownPanel kind="category" span={4} narrowSpan={6} rows={categories} onSelect={onSelect("category")} />
          </Mosaic>
        </>)}

        {res.status === "error" ? (
          <section className="dashboard-section" aria-label="Resources">
            <SectionHead title="Resources" />
            <p className="hint dashboard-hint">Your links could not be loaded: {res.error} <Button variant="link" onClick={() => void res.reload()}>Try again</Button></p>
          </section>
        ) : (
          <ResourceLinks links={res.links} full={full} onAdd={() => setDialog("new")} onEdit={setDialog}
            onOpen={(id) => void attempt(() => res.open(id))} />
        )}
      </div>

      {editor.dialog}
      {(dialog === "new" || editing) && (
        <LinkDialog key={dialog} link={editing} groups={groups} onClose={() => setDialog(null)}
          onRemove={() => { if (editing) void removeLink(editing.id, editing.name); }}
          onSave={(patch) => attempt(() => (editing ? res.update(editing.id, patch) : res.create(patch)), editing ? "Saved" : "Link added")} />
      )}
    </div>
  );
}
