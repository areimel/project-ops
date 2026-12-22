import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../../components/common/Button";
import { Dialog } from "../../../components/common/Dialog";
import { SectionHead } from "../../../components/common/SectionHead";
import { Spinner } from "../../../components/common/Spinner";
import { useResearch } from "../../../hooks/useAiNews";
import { stamp } from "../../../utils/format";
import { Response } from "../../chat/elements/response";
import "../../chat/tailwind.css";
import { researchRunning } from "./researchModel";
import "./aiNews.css";

export interface ResearchTarget {
  itemId: string;
  title: string;
  sourceName: string;
  publishedAt: number | null;   // null when the item has left the list
}

/** The brief has no links to follow: the model is told to write none, and one it writes anyway does nothing. */
const ignoreLink = () => undefined;

/** A sourced brief on one story, written as it is read. */
export function NewsResearchDialog({ target, onOpen, onClose }: { target: ResearchTarget; onOpen(itemId: string): void; onClose(): void }) {
  const { text, status, error, stopped, sources, start, stop } = useResearch(target.itemId);
  useEffect(() => { start(); }, [start]);
  const running = researchRunning({ status });

  // Portalled: the News cell is a size container, and the dialog covers the window.
  return createPortal(
    <Dialog title={target.title} size="lg" onClose={onClose}
      footer={<>
        <span className="hint dialog-foot-start resources-news-research-state" role="status">
          {status === "streaming" ? "Writing…" : stopped ? "Stopped" : status === "done" ? "Written by a model. Check the sources." : ""}
        </span>
        <Button variant="quiet" data-autofocus icon={running ? "close" : "reload"} onClick={running ? stop : start}>{running ? "Stop" : "Run again"}</Button>
      </>}>
      <p className="resources-news-meta">
        <span>{target.sourceName}</span>
        {target.publishedAt !== null && <span>{stamp(target.publishedAt)}</span>}
      </p>
      {status === "loading" && <p className="resources-news-research-wait"><Spinner label="Reading the story" /><span className="hint">Reading the story and its sources…</span></p>}
      {text !== "" && (
        <div className="chat-root resources-news-research-brief">
          <Response onLinkClick={ignoreLink}>{text}</Response>
        </div>
      )}
      {status === "error" && <p className="resources-news-failure" role="alert">{error}</p>}
      {sources.length > 0 && (
        <section className="resources-news-research-sources" aria-label="Sources">
          <SectionHead level={3} title="Sources" />
          <ol>
            {sources.map((s) => (
              <li key={s.n}>
                <span className="resources-news-research-n">[{s.n}]</span>
                {s.itemId
                  ? <button type="button" className="resources-news-research-source" onClick={() => onOpen(s.itemId!)}>{s.title}</button>
                  : <span>{s.title}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </Dialog>,
    document.body,
  );
}
