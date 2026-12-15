import { PROVIDER_LABELS, isLiveProvider, type ServiceView } from "../../../shared/usage/services";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Icon } from "../../components/common/Icon";
import { Card } from "../../components/common/Card";
import { cx } from "../../utils/cx";
import { MeterBar } from "./MeterBar";
import { freshnessLabel, providerIcon, levelTone, serviceLevel } from "./resourcesModel";

interface Props {
  service: ServiceView;
  now: number;
  /** A refresh is running (the Refresh button waits). */
  refreshing: boolean;
  onOpen(): void;
  onEdit(): void;
  onRefresh(): void;
}

/** One service: who and what plan, its meters, how fresh they are, and what can be done with it. */
export function ServiceCard({ service: s, now, refreshing, onOpen, onEdit, onRefresh }: Props) {
  const live = isLiveProvider(s.provider);
  const tone = levelTone(serviceLevel(s));
  const needsToken = live && !s.hasToken;
  return (
    <Card className={cx("resources-service", tone && `tone-${tone}`)} aria-label={s.name}>
      <header className="resources-service-head">
        <h3 className="resources-service-name">{s.name}</h3>
        <span className="resources-service-provider"><Icon name={providerIcon(s.provider)} size={14} /><Badge variant="outline">{PROVIDER_LABELS[s.provider]}</Badge></span>
      </header>
      {(s.account !== "" || s.plan !== "") && (
        <p className="resources-service-meta">{[s.account, s.plan].filter((x) => x !== "").join(" · ")}</p>
      )}
      {s.meters.length > 0
        ? <ul className="resources-meters" aria-label={`${s.name} meters`}>{s.meters.map((m) => <MeterBar key={m.key} meter={m} now={now} />)}</ul>
        : <p className="hint">No meters. Edit the service to add one.</p>}
      {needsToken && (
        <p className="hint resources-service-token">Add a token to fetch usage. <Button variant="link" onClick={onEdit}>Add token</Button></p>
      )}
      {s.lastError && <p className="resources-service-error" role="status">{s.lastError}</p>}
      <footer className="resources-service-foot">
        <span className="resources-service-fresh">{live ? freshnessLabel(s.lastFetchedAt, now) : "Entered by hand"}</span>
        <span className="btn-row">
          {s.url && <Button variant="quiet" icon="external-link" onClick={onOpen}>Open</Button>}
          <Button variant="quiet" icon="edit" onClick={onEdit}>Edit</Button>
          {live && s.hasToken && <Button variant="quiet" icon="reload" disabled={refreshing} onClick={onRefresh}>Refresh</Button>}
        </span>
      </footer>
    </Card>
  );
}
