import type { ChatStatus } from "ai/ui";
import type { Ref } from "react";
import type { AiProfileView } from "../../../shared/ai/profiles";
import { CHAT_LIMITS } from "../../../shared/ai/chat";
import { canSend, hintText, isBusy } from "./chatModel";
import {
  PromptInput, PromptInputBody, PromptInputFooter, PromptInputSelect, PromptInputSubmit, PromptInputTextarea, PromptInputTools,
} from "./elements/prompt-input";

interface Props {
  ref: Ref<HTMLTextAreaElement>;
  autoFocus: boolean;
  value: string;
  onChange(value: string): void;
  status: ChatStatus;
  profile: AiProfileView | null;
  options: readonly { value: string; label: string }[];
  choice: string;
  onChoice(value: string): void;
  onSend(text: string): void;
  onStop(): void;
}

/** The prompt box, pinned under the thread: Enter sends, Shift+Enter is a new line, the button stops an answer. */
export function ChatComposer({ ref, autoFocus, value, onChange, status, profile, options, choice, onChoice, onSend, onStop }: Props) {
  return (
    <div className="mx-auto flex w-full max-w-3xl shrink-0 flex-col gap-2 px-4 pt-2 pb-3">
      <PromptInput onSubmit={({ text }) => onSend(text)}>
        <PromptInputBody>
          <PromptInputTextarea ref={ref} autoFocus={autoFocus} maxLength={CHAT_LIMITS.messageBytes / 4}
            value={value} onChange={(e) => onChange(e.target.value)} />
        </PromptInputBody>
        <PromptInputFooter>
          <PromptInputTools>
            <PromptInputSelect aria-label="AI profile" value={choice} onChange={(e) => onChoice(e.target.value)}>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </PromptInputSelect>
          </PromptInputTools>
          <PromptInputSubmit status={status} onStop={onStop} disabled={!isBusy(status) && !canSend(value, profile, status)} />
        </PromptInputFooter>
      </PromptInput>
      <p className="text-center text-xs text-muted-foreground">{hintText(profile)}</p>
    </div>
  );
}
