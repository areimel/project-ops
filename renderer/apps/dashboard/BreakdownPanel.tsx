import { BarList } from "../../components/common/BarList";
import { MosaicCell } from "../../components/common/Mosaic";
import type { BreakdownRow } from "./intelModel";
import { PanelHint } from "./PanelParts";
import "./panels.css";

interface Props {
  kind: "stack" | "category";
  rows: BreakdownRow[];
  onSelect(id: string): void;
  span?: number;
  narrowSpan?: 6 | 12;
}

export function BreakdownPanel({ kind, rows, onSelect, span, narrowSpan }: Props) {
  const label = kind === "stack" ? "Stack" : "Category";
  return (
    <MosaicCell label={label} span={span} narrowSpan={narrowSpan}>
      {rows.length === 0 ? (
        <PanelHint>{kind === "stack" ? "No stacks detected yet." : "No categories yet."}</PanelHint>
      ) : (
        <BarList items={rows} onSelect={onSelect} ariaLabel={`Projects by ${kind}`} />
      )}
    </MosaicCell>
  );
}
