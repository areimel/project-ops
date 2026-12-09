import type { ReactNode } from "react";
import type { ServiceView } from "../../../shared/usage/services";
import { Button } from "../../components/common/Button";
import { MosaicCell } from "../../components/common/Mosaic";
import { ServiceCard } from "./ServiceCard";

interface Props {
  services: ServiceView[];
  now: number;
  refreshing: boolean;
  full: boolean;
  error?: ReactNode;
  onAdd(): void;
  onOpen(id: string): void;
  onEdit(id: string): void;
  onRefresh(id: string): void;
  span?: number;
  narrowSpan?: 6 | 12;
}

/** A card per service, the ones nearest their limit first (the caller sorts). */
export function UsagePanel({ services, now, refreshing, full, error, onAdd, onOpen, onEdit, onRefresh, span, narrowSpan }: Props) {
  return (
    <MosaicCell label="Usage" span={span} narrowSpan={narrowSpan}
      end={error ? undefined : <Button variant="quiet" icon="plus" disabled={full}
        title={full ? "The list is full. Remove a service to add another." : undefined} onClick={onAdd}>Add service</Button>}>
      {error ? <p className="hint resources-hint">{error}</p> : (
        <div className="card-grid resources-services">
          {services.map((s) => (
            <ServiceCard key={s.id} service={s} now={now} refreshing={refreshing}
              onOpen={() => onOpen(s.id)} onEdit={() => onEdit(s.id)} onRefresh={() => onRefresh(s.id)} />
          ))}
        </div>
      )}
    </MosaicCell>
  );
}
