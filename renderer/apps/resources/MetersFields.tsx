import { METER_PERIODS, SERVICE_LIMITS, type MeterPeriod, type ServiceProvider } from "../../../shared/usage/services";
import { Button } from "../../components/common/Button";
import { Dropdown } from "../../components/common/Dropdown";
import { IconButton } from "../../components/common/IconButton";
import { TextField } from "../../components/common/TextField";
import { blankMeter, limitPresets, type MeterDraft } from "./serviceDraft";

interface Props {
  provider: ServiceProvider;
  meters: MeterDraft[];
  onChange(next: MeterDraft[]): void;
  error?: string;
}

const PERIOD_LABELS: Record<MeterPeriod, string> = { day: "Resets daily", month: "Resets monthly", none: "Never resets" };
const PERIOD_OPTIONS = METER_PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }));

/** A live provider's preset meters (only the limit is yours to set), or a custom service's own list. */
export function MetersFields({ provider, meters, onChange, error }: Props) {
  const edit = (i: number, patch: Partial<MeterDraft>) => onChange(meters.map((m, n) => (n === i ? { ...m, ...patch } : m)));
  const custom = provider === "custom";
  return (
    <fieldset className="form-wide resources-meter-fields">
      <legend className="label">Meters</legend>
      {meters.length === 0 && <p className="hint">No meters yet. Add one to track a limit by hand.</p>}
      {meters.map((m, i) => (
        <div key={m.key} className={custom ? "resources-meter-edit is-custom" : "resources-meter-edit"}>
          {custom ? (
            <>
              <TextField label="Label" value={m.label} onChange={(v) => edit(i, { label: v })} placeholder="Database size" maxLength={SERVICE_LIMITS.meterLabel} />
              <TextField label="Unit" value={m.unit} onChange={(v) => edit(i, { unit: v })} placeholder="GB" maxLength={SERVICE_LIMITS.meterUnit} />
              <Dropdown label={`Period of ${m.label || "meter"}`} options={PERIOD_OPTIONS} selected={m.period} onSelect={(v) => edit(i, { period: v })}
                buttonText={PERIOD_LABELS[m.period]} className="resources-meter-period" />
              <TextField label="Used" inputMode="decimal" value={m.used} onChange={(v) => edit(i, { used: v })} />
              <TextField label="Limit" inputMode="decimal" value={m.limit} onChange={(v) => edit(i, { limit: v })} placeholder="None" />
              <IconButton icon="trash" label={`Remove ${m.label || "meter"}`} onClick={() => onChange(meters.filter((_, n) => n !== i))} />
            </>
          ) : (
            <>
              <TextField label={`${m.label} limit (${m.unit} per ${m.period})`} inputMode="decimal" value={m.limit}
                onChange={(v) => edit(i, { limit: v })} placeholder="No limit" />
              <span className="btn-row resources-presets">
                {limitPresets(provider, m.key).map((p) => (
                  <Button key={p.label} variant="quiet" onClick={() => edit(i, { limit: String(p.limit) })}>{p.label} ({p.limit})</Button>
                ))}
              </span>
            </>
          )}
        </div>
      ))}
      {custom && (
        <Button variant="quiet" icon="plus" disabled={meters.length >= SERVICE_LIMITS.meters}
          onClick={() => onChange([...meters, blankMeter(meters.map((m) => m.key))])}>Add meter</Button>
      )}
      {error && <p className="resources-form-error" role="alert">{error}</p>}
    </fieldset>
  );
}
