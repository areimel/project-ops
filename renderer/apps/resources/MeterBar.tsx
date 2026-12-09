import type { CSSProperties } from "react";
import type { Meter } from "../../../shared/usage/services";
import { cx } from "../../utils/cx";
import { levelTone, meterAmounts, meterFill, meterLevel, meterPercent, resetLabel } from "./resourcesModel";

type FillStyle = CSSProperties & { "--fill": number };

/** One meter: label and amounts, a ticked bar (the mark at 80 % is where it turns accent), then percent, reset and source. */
export function MeterBar({ meter, now }: { meter: Meter; now: number }) {
  const level = meterLevel(meter);
  const tone = levelTone(level);
  const percent = meterPercent(meter);
  const reset = resetLabel(meter.period, now);
  const style: FillStyle = { "--fill": meterFill(meter) };
  const amounts = meterAmounts(meter);
  return (
    <li className={cx("resources-meter", tone && `tone-${tone}`, level === "none" && "is-none")}>
      <div className="resources-meter-head">
        <span className="resources-meter-label">{meter.label}</span>
        <span className="resources-meter-amounts">{amounts}</span>
      </div>
      <div className="resources-meter-bar" style={style} role={meter.limit !== null && meter.used !== null ? "meter" : undefined}
        aria-label={meter.label} aria-valuemin={0} aria-valuemax={meter.limit ?? undefined} aria-valuenow={meter.used ?? undefined}
        aria-valuetext={`${amounts}${percent !== null ? `, ${percent} percent` : ""}`}>
        <span className="resources-meter-fill" />
      </div>
      <div className="resources-meter-foot">
        <span className="resources-meter-percent">{percent === null ? "–" : `${percent}%`}{level === "over" && " over"}</span>
        {reset && <span>{reset}</span>}
        {meter.source === "manual" && <span className="resources-meter-source">manual</span>}
      </div>
    </li>
  );
}
