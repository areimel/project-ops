import { useRef, useState } from "react";
import type { NewsTestItem } from "../../../../shared/news/items";
import {
  NEWS_API_LABELS, NEWS_APIS, NEWS_ITEM_KIND_LABELS, NEWS_LIMITS, NEWS_SOURCE_KINDS, NEWS_SOURCE_KIND_LABELS,
  type NewsApi, type NewsSourceItemKind, type NewsSourceKind, type NewsSourcePatch, type NewsSourceView,
} from "../../../../shared/news/sources";
import { Button } from "../../../components/common/Button";
import { Dropdown } from "../../../components/common/Dropdown";
import { FormDialog } from "../../../components/common/FormDialog";
import { Segmented } from "../../../components/common/Segmented";
import { Switch } from "../../../components/common/Switch";
import { TextField } from "../../../components/common/TextField";
import { errorMessage } from "../../../utils/errorMessage";
import { plural } from "../../../utils/plural";
import { relativeTime } from "./newsModel";
import { draftErrors, draftOf, draftPatch, emptyDraft, fieldsFor, urlLabel, withKind, type NewsSourceDraft } from "./newsSourceDraft";
import "./news.css";

interface Props {
  /** The source being edited; null for a new one. */
  source: NewsSourceView | null;
  /** Resolves when saved; a rejection's message is shown in the form and the dialog stays open. */
  onSave(patch: NewsSourcePatch): Promise<void>;
  test(patch: NewsSourcePatch): Promise<NewsTestItem[]>;
  onRemove(): void;
  onClose(): void;
  inline?: boolean;
}

type TestResult = { kind: "idle" } | { kind: "testing" } | { kind: "found"; items: NewsTestItem[] } | { kind: "error"; message: string };

const KIND_OPTIONS = NEWS_SOURCE_KINDS.map((k) => ({ value: k, label: NEWS_SOURCE_KIND_LABELS[k] }));
const API_OPTIONS = NEWS_APIS.map((a) => ({ value: a, label: NEWS_API_LABELS[a] }));
const ITEM_KIND_OPTIONS: { value: NewsSourceItemKind; label: string }[] = [
  { value: "auto", label: "Automatic" },
  ...(Object.keys(NEWS_ITEM_KIND_LABELS) as (keyof typeof NEWS_ITEM_KIND_LABELS)[]).map((k) => ({ value: k, label: NEWS_ITEM_KIND_LABELS[k] })),
];
const optionLabel = <T extends string>(options: { value: T; label: string }[], v: T): string => options.find((o) => o.value === v)?.label ?? "";

/** The form for one of the owner's own news sources, new or edit, with a Test button that shows what would be read. */
export function NewsSourceDialog({ source, onSave, test, onRemove, onClose, inline }: Props) {
  const [draft, setDraft] = useState<NewsSourceDraft>(() => (source ? draftOf(source) : emptyDraft()));
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<TestResult>({ kind: "idle" });
  const latestTest = useRef(0);
  const errors = draftErrors(draft, source === null);
  const shown = submitted ? errors : {};
  const edit = (change: (d: NewsSourceDraft) => NewsSourceDraft) => { setFailure(null); setResult({ kind: "idle" }); latestTest.current += 1; setDraft(change); };
  const set = <K extends keyof NewsSourceDraft>(key: K, value: NewsSourceDraft[K]) => edit((d) => ({ ...d, [key]: value }));

  const runTest = async () => {
    const { name: _name, ...rest } = errors;   // a test needs no name
    if (Object.keys(rest).length > 0) { setSubmitted(true); return; }
    const id = ++latestTest.current;
    setResult({ kind: "testing" });
    try {
      const items = await test(draftPatch({ ...draft, name: draft.name.trim() || "Test" }, null));
      if (id === latestTest.current) setResult({ kind: "found", items });
    } catch (e) {
      if (id === latestTest.current) setResult({ kind: "error", message: errorMessage(e) });
    }
  };

  const patch = (): NewsSourcePatch | "invalid" | null => {
    if (Object.keys(errors).length > 0) return "invalid";
    const p = draftPatch(draft, source);
    return source && Object.keys(p).length === 0 ? null : p;
  };
  const save = async (p: NewsSourcePatch | "invalid"): Promise<boolean> => {
    if (p === "invalid") { setSubmitted(true); return false; }
    try { await onSave(p); return true; } catch (e) { setFailure(errorMessage(e)); return false; }
  };

  const fields = fieldsFor(draft.kind);
  return (
    <FormDialog title={source ? "Edit news source" : "Add a news source"} size="lg" saveLabel={source ? "Save changes" : "Add source"}
      invalid={false} patch={patch} onSave={save} onRemove={source ? onRemove : undefined} onClose={onClose} inline={inline} formClassName="form-grid">
      <TextField label="Name" data-autofocus value={draft.name} onChange={(v) => set("name", v)} error={shown.name} maxLength={NEWS_LIMITS.name} />
      <div className="resources-news-field">
        <span className="label">Kind</span>
        {source ? <span className="resources-news-fixed">{NEWS_SOURCE_KIND_LABELS[source.kind]}</span> : (
          <Segmented label="Kind" options={KIND_OPTIONS} value={draft.kind} onChange={(k: NewsSourceKind) => edit((d) => withKind(d, k))} />
        )}
      </div>
      {draft.kind === "api" && (
        <div className="resources-news-field">
          <span className="label">API</span>
          <Dropdown label="API" options={API_OPTIONS} selected={draft.api === "" ? "statuspage" : draft.api} buttonText={optionLabel(API_OPTIONS, draft.api === "" ? "statuspage" : draft.api)}
            onSelect={(a: NewsApi) => set("api", a)} />
          {shown.api && <p className="resources-form-error" role="alert">{shown.api}</p>}
        </div>
      )}
      <div className="resources-news-url form-wide">
        <TextField label={urlLabel(draft.kind, draft.api)} value={draft.url} onChange={(v) => set("url", v)} error={shown.url}
          placeholder="https://" spellCheck={false} inputMode="url" />
        <Button variant="quiet" disabled={result.kind === "testing"} onClick={() => void runTest()}>{result.kind === "testing" ? "Testing" : "Test"}</Button>
      </div>
      <TestOutput result={result} />
      <div className="resources-news-field">
        <span className="label">Mark items as</span>
        <Dropdown label="Mark items as" options={ITEM_KIND_OPTIONS} selected={draft.itemKind} buttonText={optionLabel(ITEM_KIND_OPTIONS, draft.itemKind)}
          onSelect={(k) => set("itemKind", k)} />
      </div>
      {fields.map((f) => (
        <div key={f.key} className="resources-news-map">
          <TextField label={f.required ? f.label : `${f.label} (optional)`} value={draft[f.key]} onChange={(v) => set(f.key, v)}
            error={shown[f.key]} aria-describedby={`news-hint-${f.key}`} spellCheck={false} maxLength={NEWS_LIMITS.at} />
          <p className="hint" id={`news-hint-${f.key}`}>{f.hint}</p>
        </div>
      ))}
      {source && (
        <div className="resources-news-field">
          <span className="label">Enabled</span>
          <Switch label="Enabled" checked={draft.enabled} onChange={(on) => set("enabled", on)} />
        </div>
      )}
      {failure && <p className="resources-form-error form-wide" role="alert">{failure}</p>}
    </FormDialog>
  );
}

function TestOutput({ result }: { result: TestResult }) {
  if (result.kind === "idle") return null;
  const now = Date.now();
  return (
    <div className="resources-news-test form-wide" role="status" aria-live="polite">
      {result.kind === "testing" && <p className="hint">Reading the address.</p>}
      {result.kind === "error" && <p className="resources-form-error">{result.message}</p>}
      {result.kind === "found" && (result.items.length === 0 ? (
        <p className="hint">The address was read, but no news items were found. Check the fields above.</p>
      ) : (
        <>
          <p className="label">Found {plural(result.items.length, "item", "items")}</p>
          <ul className="resources-news-testlist">
            {result.items.map((i, n) => (
              <li key={n}>
                <span className="resources-news-test-title">{i.title}</span>
                <span className="resources-news-meta">
                  <span>{NEWS_ITEM_KIND_LABELS[i.kind]}</span>
                  {i.publishedAt !== null && <span>{relativeTime(i.publishedAt, now)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      ))}
    </div>
  );
}
