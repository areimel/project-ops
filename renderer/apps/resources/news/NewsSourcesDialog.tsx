import { NEWS_PRESETS } from "../../../../shared/news/presets";
import { NEWS_LIMITS, NEWS_SOURCE_KIND_LABELS, type NewsSourcePatch, type NewsSourceView } from "../../../../shared/news/sources";
import { Button } from "../../../components/common/Button";
import { Dialog } from "../../../components/common/Dialog";
import { SectionHead } from "../../../components/common/SectionHead";
import { Switch } from "../../../components/common/Switch";
import { useAttempt } from "../../../hooks/useAttempt";
import { Icon } from "../../../components/common/Icon";
import { ownSources, presetRows, sourceIcon } from "./newsModel";
import { canAddNewsSource } from "./newsSectionModel";
import "./news.css";

interface Props {
  sources: readonly NewsSourceView[];
  create(patch: NewsSourcePatch): Promise<unknown>;
  update(id: string, patch: NewsSourcePatch): Promise<unknown>;
  onEdit(id: string): void;
  onAdd(): void;
  onClose(): void;
  inline?: boolean;
}

/** The catalogue of known sources as switches, then the owner's own sources. */
export function NewsSourcesDialog({ sources, create, update, onEdit, onAdd, onClose, inline }: Props) {
  const attempt = useAttempt();
  const groups = presetRows(NEWS_PRESETS, sources);
  const own = ownSources(sources);
  const canAdd = canAddNewsSource(sources);
  return (
    <Dialog title="News sources" size="lg" onClose={onClose} inline={inline}
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="resources-news-sources">
        <p className="hint">Switch on the services you depend on. Their status and release news is read in the background.</p>
        {groups.map((g) => (
          <section key={g.group} className="resources-news-group" aria-label={g.group}>
            <SectionHead title={g.group} level={3} />
            <ul className="resources-news-sourcelist">
              {g.rows.map((r) => (
                <li key={r.preset.id} className="resources-news-source-row">
                  <div className="resources-news-source-text">
                    <span className="resources-news-source-name"><Icon name={sourceIcon(r.preset.id)} size={14} />{r.preset.name}</span>
                    <span className="hint">{r.preset.about}</span>
                    {r.lastError && r.enabled && <span className="resources-news-source-error">{r.lastError}</span>}
                  </div>
                  <Switch label={`Follow ${r.preset.name}`} checked={r.on && r.enabled}
                    disabled={!r.on && !canAdd}
                    onChange={(on) => void attempt(() => (r.sourceId === null ? create({ preset: r.preset.id }) : update(r.sourceId, { enabled: on })))} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section className="resources-news-group" aria-label="Your sources">
          <SectionHead title="Your sources" level={3}
            end={<Button variant="quiet" icon="plus" disabled={!canAdd} title={canAdd ? undefined : `You can keep at most ${NEWS_LIMITS.max} news sources.`} onClick={onAdd}>Add source</Button>} />
          {own.length === 0 ? (
            <p className="hint">Add a feed, a JSON address or a page of your own.</p>
          ) : (
            <ul className="resources-news-sourcelist">
              {own.map((s) => (
                <li key={s.id} className="resources-news-source-row">
                  <div className="resources-news-source-text">
                    <span className="resources-news-source-name"><Icon name={sourceIcon(s.preset)} size={14} />{s.name}</span>
                    <span className="hint">{NEWS_SOURCE_KIND_LABELS[s.kind]}</span>
                    {s.lastError && s.enabled && <span className="resources-news-source-error">{s.lastError}</span>}
                  </div>
                  <Button variant="quiet" icon="edit" onClick={() => onEdit(s.id)} aria-label={`Edit ${s.name}`}>Edit</Button>
                  <Switch label={`Follow ${s.name}`} checked={s.enabled} onChange={(on) => void attempt(() => update(s.id, { enabled: on }))} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  );
}
