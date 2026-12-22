import { TokenField } from "../../../../components/common/TokenField";
import { Live } from "../../Live";
import type { CatalogueEntry } from "../../types";

const noop = () => {};
const HELP = "It is stored encrypted and never shown again.";
const base = { value: "", onChange: noop, removed: false, onRemovedChange: noop, help: HELP };

export const entry = {
  id: "token-field",
  title: "TokenField",
  family: "inputs",
  source: "renderer/components/common/TokenField.tsx",
  exports: ["TokenField"],
  purpose: "Write-only entry for a secret such as an API token or key. A stored secret is only reported as saved, with Replace and Remove; its value never comes back to the page.",
  useFor: [
    "A service's API token (Resources) and an AI profile's API key (Settings > AI).",
    "Any secret main stores encrypted and never returns.",
  ],
  notFor: [
    "A value the owner should be able to read or edit again: use TextField.",
  ],
  snippet: "<TokenField\n  noun=\"key\"\n  hasToken={profile.hasKey}\n  value={draft.key}\n  onChange={(v) => set(\"key\", v)}\n  removed={removeKey}\n  onRemovedChange={setRemoveKey}\n  help=\"It is stored encrypted and never shown again.\"\n/>",
  specimens: [
    { label: "Nothing stored", render: () => <TokenField {...base} hasToken={false} /> },
    { label: "Token saved", render: () => <TokenField {...base} hasToken /> },
    { label: "Removed when saved", render: () => <TokenField {...base} hasToken removed /> },
    { label: "Key wording", render: () => <TokenField {...base} noun="key" hasToken={false} /> },
    { label: "With an error", render: () => <TokenField {...base} hasToken={false} value="abc" error="That does not look like an API token." /> },
    {
      label: "Live: replace, remove, keep",
      render: () => (
        <Live initial={{ value: "", removed: false }}>
          {(s, set) => (
            <TokenField hasToken help={HELP} value={s.value} removed={s.removed}
              onChange={(value) => set({ ...s, value })} onRemovedChange={(removed) => set({ ...s, removed })} />
          )}
        </Live>
      ),
    },
  ],
  notes: [
    "hasToken and removed are the owner's saved and pending state: the form, not the field, removes the secret on save.",
    "It spans both columns of a form-grid.",
  ],
} satisfies CatalogueEntry;
