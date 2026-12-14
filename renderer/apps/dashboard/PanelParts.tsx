import type { ReactNode } from "react";

/** Where a panel sits in a mosaic: columns of 12 (wide, then narrow). */
export interface PanelSpan {
  span?: number;
  narrowSpan?: 6 | 12;
}

/** The small mono count shown at the right of a panel's label. */
export function PanelCount({ children }: { children: ReactNode }) {
  return <span className="dashboard-panel-count">{children}</span>;
}

/** A calm line for a panel with nothing to show. */
export function PanelHint({ children }: { children: ReactNode }) {
  return <p className="hint dashboard-panel-hint">{children}</p>;
}
