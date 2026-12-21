import { Readout, ReadoutRow } from "../../../components/common/Readout";
import type { StatusCounts } from "../intelModel";

export function PlateReadouts({ counts, tasks }: { counts: StatusCounts; tasks: { open: number; overdue: number } | null }) {
  return (
    <ReadoutRow ariaLabel="Project and task counts" className={tasks ? "dashboard-plate-readouts" : "dashboard-plate-readouts dashboard-plate-readouts-6"}>
      <Readout size="lg" value={counts.total} label="Total" />
      <Readout size="lg" value={counts.active} label="Active" />
      <Readout size="lg" value={counts.paused} label="Paused" />
      <Readout size="lg" value={counts.archived} label="Archived" />
      <Readout size="lg" value={counts.dirty} label="Uncommitted" tone={counts.dirty > 0 ? "accent" : undefined} />
      <Readout size="lg" value={counts.missing} label="Missing" tone={counts.missing > 0 ? "danger" : undefined} />
      {tasks && <Readout size="lg" value={tasks.open} label="Tasks" />}
      {tasks && <Readout size="lg" value={tasks.overdue} label="Overdue" tone={tasks.overdue > 0 ? "danger" : undefined} />}
    </ReadoutRow>
  );
}
