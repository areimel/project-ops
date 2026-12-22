import type { ChatStatus, UIMessage } from "ai/ui";
import { Icon } from "../../components/common/Icon";
import { isBusy, showLoader } from "./chatModel";
import { ChatMessage } from "./ChatMessage";
import { Conversation, ConversationContent, ConversationScrollButton } from "./elements/conversation";
import { Loader } from "./elements/loader";
import { Button } from "./ui/button";

interface Props {
  messages: readonly UIMessage[];
  status: ChatStatus;
  error: string | null;
  onRetry(): void;
  onOpenLink(messageId: string, index: number): void;
}

/** The scrolling log, with the waiting mark and a failed turn's row at its end. */
export function ChatThread({ messages, status, error, onRetry, onOpenLink }: Props) {
  return (
    <Conversation aria-label="Messages">
      <ConversationContent className="mx-auto w-full max-w-3xl">
        {messages.map((m, i) => (
          <ChatMessage key={m.id} message={m} streaming={isBusy(status) && i === messages.length - 1} onOpenLink={onOpenLink} />
        ))}
        {showLoader(status, messages) && <Loader />}
        {status === "error" && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-destructive p-3 text-sm" role="alert">
            <span className="text-destructive-text"><Icon name="warning-box" size={16} /></span>
            <span className="min-w-0 flex-1 wrap-anywhere">{error ?? "The answer failed."}</span>
            <Button onClick={onRetry} size="sm" variant="outline"><Icon name="reload" size={16} />Retry</Button>
          </div>
        )}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
  );
}
