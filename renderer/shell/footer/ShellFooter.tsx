import { ShellNewsStrip, type NewsStripModel } from "../ShellNewsStrip";
import { FooterCount } from "./FooterCount";
import { FooterLastRefreshed } from "./FooterLastRefreshed";
import { FooterRefresh } from "./FooterRefresh";
import { FooterVersion } from "./FooterVersion";
import type { FooterModel } from "./footerModel";
import { useRefreshAll } from "./useRefreshAll";
import "./footer.css";

interface Props { news: NewsStripModel | null; model: FooterModel }

/** The footer on every screen: the news strip, then the count, last refreshed, the global refresh and the version. */
export function ShellFooter({ news, model }: Props) {
  const all = useRefreshAll();
  return (
    <footer className="shell-footer">
      {news && <ShellNewsStrip model={news} />}
      <div className="shell-footer-cells" aria-label="Status" role="group">
        {model.count && <FooterCount count={model.count} />}
        <FooterLastRefreshed times={all.times} running={all.running} />
        <FooterRefresh running={all.running} onRefresh={all.refresh} />
        <FooterVersion state={model.state} />
      </div>
    </footer>
  );
}
