import type { ReactNode } from "react";
import { cx } from "../../utils/cx";
import { barcodeBars } from "./graphicsModel";
import type { StatusTone } from "./StatusDot";

/** A diagonal-striped strip with a solid label plate in the middle. */
export function HazardBand({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cx("hazard", className)} aria-hidden="true">
      <span className="hazard-plate">{children}</span>
    </div>
  );
}

/** Bars derived from an id (see barcodeBars); stretches to the width of its box. */
export function Barcode({ id, height = 40, className }: { id: string; height?: number; className?: string }) {
  const { bars, width } = barcodeBars(id);
  return (
    <svg className={cx("barcode", className)} aria-hidden="true" viewBox={`0 0 ${width} 10`} preserveAspectRatio="none"
      height={height} width="100%" fill="currentColor">
      {bars.map((b) => <rect key={b.x} x={b.x} y={0} width={b.w} height={10} />)}
    </svg>
  );
}

/** Four corner marks, positioned in the nearest positioned ancestor. */
export function RegMarks({ className }: { className?: string }) {
  return (
    <>
      {["tl", "tr", "bl", "br"].map((c) => <span key={c} className={cx("reg-mark", `reg-mark-${c}`, className)} aria-hidden="true" />)}
    </>
  );
}

/** A double-ruled stamped box. Not hidden: it carries text. */
export function Stamp({ tone = "accent", children, className }: { tone?: StatusTone; children: ReactNode; className?: string }) {
  return <span className={cx("stamp", `tone-${tone}`, className)}><span className="stamp-inner">{children}</span></span>;
}

/** A small field of dots, a decorative filler. */
export function DotGrid({ className }: { className?: string }) {
  return <span className={cx("dotgrid", className)} aria-hidden="true" />;
}
