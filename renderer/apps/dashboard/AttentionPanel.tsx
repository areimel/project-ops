import { useState } from "react";
import { Icon } from "../../components/common/Icon";
import { Button } from "../../components/common/Button";
import { Ledger, LedgerRow } from "../../components/common/Ledger";
import { MosaicCell } from "../../components/common/Mosaic";
import { StatusDot } from "../../components/common/StatusDot";
import { attentionIcon, type AttentionItem } from "./intelModel";
import { PanelCount, PanelHint, type PanelSpan } from "./PanelParts";
import "./panels.css";

const CAP = 6;

interface Props extends PanelSpan {
  items: AttentionItem[];
  onShow(id: string): void;
  onUnsorted(): void;
  onTasks(): void;
  onResources(): void;
  onNews(): void;
  onUpdate(): void;
}

const TONE_LABEL = { accent: "Notice", danger: "Problem", muted: "Note", success: "Fine" } as const;

export function AttentionPanel({ items, onShow, onUnsorted, onTasks, onResources, onNews, onUpdate, span, narrowSpan }: Props) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, CAP);
  const openItem = (i: AttentionItem) => {
    if (i.kind === "tasks") onTasks();
    else if (i.kind === "usage") onResources();
    else if (i.kind === "news") onNews();
    else if (i.kind === "update") onUpdate();
    else if (i.kind === "unsorted" || i.projectId === null) onUnsorted();
    else onShow(i.projectId);
  };
  return (
    <MosaicCell label="Needs attention" end={items.length > 0 ? <PanelCount>{items.length}</PanelCount> : undefined} span={span} narrowSpan={narrowSpan}>
      {items.length === 0 ? (
        <PanelHint>Nothing needs attention. Uncommitted changes, missing folders, stale projects, overdue tasks, open incidents, service limits or renewals and app updates show up here.</PanelHint>
      ) : (
        <>
          <Ledger ariaLabel="Items that need attention">
            {shown.map((i, n) => (
              <LedgerRow
                key={`${i.kind}-${i.projectId ?? "none"}-${n}`}
                lead={<span className="dashboard-lead"><StatusDot hideLabel tone={i.tone}>{TONE_LABEL[i.tone]}</StatusDot><span className={`dashboard-lead-icon tone-${i.tone}`}><Icon name={attentionIcon(i)} size={14} /></span></span>}
                title={i.name}
                onTitle={() => openItem(i)}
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
