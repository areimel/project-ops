import { ShellNewsStrip, type NewsStripModel } from "../ShellNewsStrip";
import { FooterCount } from "./FooterCount";
import { FooterVersion } from "./FooterVersion";
import type { FooterModel } from "./footerModel";
import "./footer.css";

interface Props { news: NewsStripModel | null; model: FooterModel }

/** The footer on every screen: the news strip, then the status cells. */
export function ShellFooter({ news, model }: Props) {
  return (
    <footer className="shell-footer">
      {news && <ShellNewsStrip model={news} />}
      <div className="shell-footer-cells" aria-label="Status" role="group">
        {model.count && <FooterCount count={model.count} />}
        <FooterVersion state={model.state} />
      </div>
    </footer>
  );
}
