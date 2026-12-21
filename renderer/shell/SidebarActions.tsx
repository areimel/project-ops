import { TASKS_APP_ID } from "../apps/tasks/tasksModel";
import { Button } from "../components/common/Button";
import type { IconName } from "../components/common/Icon";
import { IconButton } from "../components/common/IconButton";
import { PROJECTS_APP_ID } from "./navBadges";

interface Props {
  collapsed: boolean;
  /** The screens that exist now; an action whose screen is gone is not shown. */
  appIds: readonly string[];
  hintOf(id: string): string;
  /** Open `appId`, then run `commandId` once that screen has registered it. */
  onRun(appId: string, commandId: string): void;
}

interface Action { key: string; label: string; icon: IconName; command: string; appId: string }

const ACTIONS: readonly Action[] = [
  { key: "task", label: "New task", icon: "plus", command: "tasks.new", appId: TASKS_APP_ID },
  { key: "folder", label: "Add folder", icon: "folder", command: "projects.add-folder", appId: PROJECTS_APP_ID },
];

/** The sidebar's quick actions: new task and add folder. The global refresh is in the footer. */
export function SidebarActions({ collapsed, appIds, hintOf, onRun }: Props) {
  const actions = ACTIONS.filter((a) => appIds.includes(a.appId));
  if (!actions.length) return null;
  const tip = (a: Action) => {
    const hint = hintOf(a.command);
    return hint && !hint.startsWith(a.label) ? `${a.label} (${hint})` : hint || a.label;
  };

  return (
    <div className="shell-quick">
      {!collapsed && <div className="shell-quick-kicker label">Quick actions</div>}
      <div className="shell-quick-list">
        {actions.map((a) => collapsed
          ? <IconButton key={a.key} icon={a.icon} label={tip(a)} onClick={() => onRun(a.appId, a.command)} />
          : <Button key={a.key} variant="quiet" icon={a.icon} title={tip(a)} onClick={() => onRun(a.appId, a.command)}>{a.label}</Button>)}
      </div>
    </div>
  );
}
