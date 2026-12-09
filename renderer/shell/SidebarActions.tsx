import { TASKS_APP_ID } from "../apps/tasks/tasksModel";
import { lastScanAt } from "../apps/dashboard/intelModel";
import { Button } from "../components/common/Button";
import type { IconName } from "../components/common/Icon";
import { IconButton } from "../components/common/IconButton";
import { Spinner } from "../components/common/Spinner";
import { useAttempt } from "../hooks/useAttempt";
import { useNow } from "../hooks/useNow";
import { useProjects } from "../hooks/useProjects";
import { useRoots, useScanState } from "../hooks/useProjectRoots";
import { scanMessage } from "../utils/projectText";
import { PROJECTS_APP_ID } from "./navBadges";
import { canRescan, scanLine } from "./quickActionsModel";

interface Props {
  collapsed: boolean;
  hintOf(id: string): string;
  /** Open `appId`, then run `commandId` once that screen has registered it. */
  onRun(appId: string, commandId: string): void;
}

interface Action { key: string; label: string; icon: IconName; command?: string; disabled?: boolean; run(): void }

/** The sidebar's quick actions: new task, add folder and rescan, with the scan state under them. */
export function SidebarActions({ collapsed, hintOf, onRun }: Props) {
  const api = useProjects();
  const { roots } = useRoots();
  const scanning = useScanState();
  const attempt = useAttempt();
  const now = useNow([api.projects]);
  const rescan = canRescan(scanning, roots.length);

  const actions: Action[] = [
    { key: "task", label: "New task", icon: "plus", command: "tasks.new", run: () => onRun(TASKS_APP_ID, "tasks.new") },
    { key: "folder", label: "Add folder", icon: "folder", command: "projects.add-folder", run: () => onRun(PROJECTS_APP_ID, "projects.add-folder") },
    { key: "scan", label: "Rescan", icon: "refresh", command: "projects.rescan", disabled: !rescan, run: () => { if (rescan) void attempt(api.scan, scanMessage); } },
  ];
  const tip = (a: Action) => {
    const hint = a.command ? hintOf(a.command) : "";
    return hint && !hint.startsWith(a.label) ? `${a.label} (${hint})` : hint || a.label;
  };

  return (
    <div className="shell-quick">
      {!collapsed && <div className="shell-quick-kicker label">Quick actions</div>}
      <div className="shell-quick-list">
        {actions.map((a) => collapsed
          ? <IconButton key={a.key} icon={a.icon} label={tip(a)} disabled={a.disabled} onClick={a.run} />
          : <Button key={a.key} variant="quiet" icon={a.icon} title={tip(a)} disabled={a.disabled} onClick={a.run}>{a.label}</Button>)}
      </div>
      {!collapsed && (
        <div className="shell-quick-scan" aria-live="polite">
          {scanning && <Spinner label="Scanning" />}
          <span>{scanLine(scanning, lastScanAt(api.projects), now)}</span>
        </div>
      )}
    </div>
  );
}
