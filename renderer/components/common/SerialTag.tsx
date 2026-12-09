import { cx } from "../../utils/cx";
import { splitSerial } from "./graphicsModel";

export interface SerialTagProps {
  /** The project's serial, such as "DT-0023". */
  serial: string;
  size?: "sm" | "md";
  /** Makes the tag a button that copies the serial. Without it the tag is plain text. */
  onCopy?: () => void;
  className?: string;
}

/** An inventory tag: the code on an accent block, the number on an outlined block. */
export function SerialTag({ serial, size = "sm", onCopy, className }: SerialTagProps) {
  const { code, no } = splitSerial(serial);
  const cls = cx("serial-tag", `serial-tag-${size}`, className);
  const parts = (
    <>
      {code && <span className="serial-tag-code">{code}</span>}
      <span className="serial-tag-no">{no}</span>
    </>
  );
  if (onCopy) {
    return (
      <button type="button" className={cls} title={`Copy serial ${serial}`} aria-label={`Serial ${serial}, copy`} onClick={onCopy}>{parts}</button>
    );
  }
  return <span className={cls} aria-label={`Serial ${serial}`}>{parts}</span>;
}
