import { ShellNewsStrip, type NewsStripModel } from "../ShellNewsStrip";
import { FooterCount } from "./FooterCount";
import { FooterLastRefreshed } from "./FooterLastRefreshed";
import { FooterRefresh } from "./FooterRefresh";
import { FooterUpdate } from "./FooterUpdate";
import { FooterVersion } from "./FooterVersion";
import type { FooterModel } from "./footerModel";
import { useRefreshAll } from "./useRefreshAll";
import "./footer.css";

interface Props {
  news: NewsStripModel | null;
  model: FooterModel;
  /** The update cell beside the version: its label and what a click does; null while there is no notice. */
  update: { label: string; onOpen(): void } | null;
}

/** The footer on every screen: the news strip, then the count, last refreshed, the global refresh, the update notice and the version. */
export function ShellFooter({ news, model, update }: Props) {
  const all = useRefreshAll();
  return (
    <footer className="shell-footer">
      {news && <ShellNewsStrip model={news} />}
      <div className="shell-footer-cells" aria-label="Status" role="group">
        {model.count && <FooterCount count={model.count} />}
        <FooterLastRefreshed times={all.times} running={all.running} />
        <FooterRefresh running={all.running} onRefresh={all.refresh} />
        {update && <FooterUpdate label={update.label} onOpen={update.onOpen} />}
        <FooterVersion state={model.state} />
      </div>
    </footer>
  );
}
