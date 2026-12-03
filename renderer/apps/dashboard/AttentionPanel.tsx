import { useState } from "react";
import { Button } from "../../components/common/Button";
import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import { StatusDot } from "../../components/common/StatusDot";
import type { AttentionItem } from "./intelModel";
import { PanelCount, PanelHint } from "./PanelParts";
import "./panels.css";

const CAP = 6;

interface Props {
  items: AttentionItem[];
  onShow(id: string): void;
  onUnsorted(): void;
  onTasks(): void;
  span?: number;
  narrowSpan?: 6 | 12;
}

const TONE_LABEL = { accent: "Notice", danger: "Problem", muted: "Note", success: "Fine" } as const;

export function AttentionPanel({ items, onShow, onUnsorted, onTasks, span, narrowSpan }: Props) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, CAP);
  return (
    <MosaicCell label="Needs attention" end={items.length > 0 ? <PanelCount>{items.length}</PanelCount> : undefined} span={span} narrowSpan={narrowSpan}>
      {items.length === 0 ? (
        <PanelHint>Nothing needs attention. Uncommitted changes, missing folders, stale projects and overdue tasks show up here.</PanelHint>
      ) : (
        <>
          <Ledger ariaLabel="Items that need attention">
            {shown.map((i) => (
              <LedgerRow
                key={`${i.kind}-${i.projectId ?? "none"}`}
                lead={<StatusDot hideLabel tone={i.tone}>{TONE_LABEL[i.tone]}</StatusDot>}
                title={i.name}
                onTitle={() => (i.kind === "tasks" ? onTasks() : i.kind === "unsorted" || i.projectId === null ? onUnsorted() : onShow(i.projectId))}
                meta={i.detail}
              />
            ))}
          </Ledger>
          {items.length > CAP && (
            <Button variant="quiet" className="dashboard-panel-more" onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? "Show fewer" : `Show all ${items.length}`}
            </Button>
          )}
        </>
      )}
    </MosaicCell>
  );
}
