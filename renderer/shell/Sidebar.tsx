import type { ReactNode } from "react";
import { Icon, type IconName } from "../components/common/Icon";
import { IconButton } from "../components/common/IconButton";
import type { StatusTone } from "../components/common/StatusDot";
import "./sidebar.css";

export const SIDEBAR_ID = "shell-sidebar";

/** A count on a link; `label` says what it counts ("3 need attention") and goes in the tooltip. */
export interface NavBadge { count: number; tone: StatusTone; label?: string }

export interface SidebarProps {
  /** Every screen, in registry order. */
  apps: readonly { id: string; name: string; icon: IconName }[];
  /** The screen on show; null in Settings. */
  activeApp: string | null;
  onOpenApp(id: string): void;
  /** Tooltip text per command id (the link asks for `go.<id>`). */
  hintOf(id: string): string;
  collapsed: boolean;
  onToggle(): void;
  /** A count per app id; null or missing shows none. */
  badges?: Record<string, NavBadge | null>;
  /** Below the links (quick actions); always rendered, in the `.shell-sidebar-extra` wrapper. */
  children?: ReactNode;
}

/** The app's screen switch: a column of links that folds to an icon rail. */
export function Sidebar({ apps, activeApp, onOpenApp, hintOf, collapsed, onToggle, badges, children }: SidebarProps) {
  return (
    <aside className="shell-sidebar" id={SIDEBAR_ID} data-collapsed={collapsed}>
      <div className="shell-sidebar-head">
        <IconButton icon={collapsed ? "chevronRight" : "chevronLeft"} label={collapsed ? "Show the sidebar" : "Fold the sidebar"}
          aria-expanded={!collapsed} aria-controls={SIDEBAR_ID} onClick={onToggle} />
      </div>
      <nav className="shell-sidebar-nav" aria-label="Screens">
        {apps.map((a) => {
          const badge = badges?.[a.id];
          const hint = hintOf(`go.${a.id}`);
          const title = badge && badge.count > 0 && badge.label ? `${a.name}: ${badge.label}${hint ? ` (${hint})` : ""}` : hint;
          return (
            <button key={a.id} type="button" className="shell-sidebar-link" aria-current={a.id === activeApp ? "page" : undefined}
              title={title || undefined} onClick={() => onOpenApp(a.id)}>
              <Icon name={a.icon} />
              <span className={`shell-sidebar-name label${collapsed ? " visually-hidden" : ""}`}>{a.name}</span>
              {badge && badge.count > 0 && (
                <span className={`shell-sidebar-badge tone-${badge.tone}`} aria-hidden="true">{badge.count}</span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="shell-sidebar-extra">{children}</div>
    </aside>
  );
}
