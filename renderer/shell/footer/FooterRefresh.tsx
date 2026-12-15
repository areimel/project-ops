import { IconButton } from "../../components/common/IconButton";

/** The global refresh button: projects, usage and news at once. Held while any of them runs. */
export function FooterRefresh({ running, onRefresh }: { running: boolean; onRefresh(): void }) {
  return (
    <IconButton icon="refresh" label={running ? "Refreshing all data" : "Refresh all data"} className="shell-footer-refresh"
      disabled={running} aria-busy={running || undefined} onClick={onRefresh} />
  );
}
