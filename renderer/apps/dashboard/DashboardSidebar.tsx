import type { ReactNode } from "react";
import { IconButton } from "../../components/common/IconButton";
import { Mosaic } from "../../components/common/Mosaic";
import type { StatusTone } from "../../components/common/StatusDot";
import "./sidebar.css";

export const SIDEBAR_ID = "dashboard-sidebar";

interface Props {
  collapsed: boolean;
  onToggle(): void;
  /** How many items need attention, shown on the folded rail; null hides it (no projects yet). */
  attention: { count: number; tone: StatusTone } | null;
  children: ReactNode;
}

/** The dashboard's left column: its panels in one mosaic, or, folded, a thin rail with the toggle and the attention count. */
export function DashboardSidebar({ collapsed, onToggle, attention, children }: Props) {
  const toggle = (
    <IconButton icon={collapsed ? "chevronRight" : "chevronLeft"} label={collapsed ? "Show the sidebar" : "Fold the sidebar"}
      aria-expanded={!collapsed} aria-controls={SIDEBAR_ID} onClick={onToggle} className="dashboard-sidebar-toggle" />
  );
  if (collapsed) {
    return (
      <div className="dashboard-rail">
        {toggle}
        <span className="label dashboard-rail-label" aria-hidden="true">Field log</span>
        {attention && attention.count > 0 && (
          <span className={`dashboard-rail-count tone-${attention.tone}`} title={`${attention.count} need attention`}>
            {attention.count}<span className="visually-hidden"> need attention</span>
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="dashboard-sidebar-body">
      <div className="dashboard-sidebar-head">
        <span className="kicker">Field log</span>
        {toggle}
      </div>
      <Mosaic aria-label="Sidebar panels">{children}</Mosaic>
    </div>
  );
}
