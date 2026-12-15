/** The screen's count, as the app reports it through `useTitleInfo`. */
export function FooterCount({ count }: { count: string }) {
  return <span className="shell-footer-cell shell-footer-count label">{count}</span>;
}
