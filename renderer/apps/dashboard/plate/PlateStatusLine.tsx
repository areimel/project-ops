/** The inverted strip that sums the board up in one sentence. */
export function PlateStatusLine({ line }: { line: { clear: boolean; text: string } }) {
  return (
    <p className={`dashboard-plate-line${line.clear ? "" : " is-alert"}`} role="status">
      <span className="label dashboard-plate-line-tag">Status</span>
      <span className="dashboard-plate-line-text">{line.text}</span>
    </p>
  );
}
