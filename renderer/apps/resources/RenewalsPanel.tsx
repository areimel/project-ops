import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import { RENEWAL_SOON_DAYS, renewalCode, type RenewalRow } from "./resourcesModel";

interface Props { rows: RenewalRow[]; onEdit(id: string): void; span?: number; narrowSpan?: 6 | 12 }

/** Renewal and billing dates as countdown codes, soonest first; one that has passed stays for 30 days as overdue. */
export function RenewalsPanel({ rows, onEdit, span, narrowSpan }: Props) {
  return (
    <MosaicCell label="Renewals" span={span} narrowSpan={narrowSpan}
      end={rows.length > 0 ? <span className="resources-count">{rows.length}</span> : undefined}>
      {rows.length === 0 ? (
        <p className="hint resources-hint">No renewal dates. Add one when you edit a service.</p>
      ) : (
        <Ledger ariaLabel="Renewal dates">
          {rows.map((r) => (
            <LedgerRow key={r.id}
              tone={r.overdue ? "danger" : r.days <= RENEWAL_SOON_DAYS ? "accent" : undefined}
              lead={<span className="resources-code">{renewalCode(r.days)}</span>}
              title={r.name} onTitle={() => onEdit(r.id)}
              meta={[r.date, r.plan, r.overdue ? "overdue" : ""].filter((x) => x !== "").join(" · ")} />
          ))}
        </Ledger>
      )}
    </MosaicCell>
  );
}
