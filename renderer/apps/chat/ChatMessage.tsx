import type { UIMessage } from "ai/ui";
import { memo } from "react";
import { toolLabel, toolPartName } from "./chatModel";
import { Message, MessageContent } from "./elements/message";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "./elements/reasoning";
import { Response } from "./elements/response";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput, type ToolState } from "./elements/tool";
import { shownToolState } from "./elements/toolModel";

interface Props {
  message: UIMessage;
  /** True for the answer that is still arriving. */
  streaming: boolean;
  onOpenLink(messageId: string, index: number): void;
}

/** One turn: the owner's words as written; the assistant's markdown, reasoning and tool calls in order. */
export const ChatMessage = memo(({ message, streaming, onOpenLink }: Props) => {
  if (message.role === "system" || message.parts.length === 0) return null;
  const user = message.role === "user";
  return (
    <Message from={message.role}>
      <MessageContent>
        {message.parts.map((part, i) => {
          if (part.type === "text") {
            if (part.text === "") return null;
            return user
              ? <div key={i} className="whitespace-pre-wrap wrap-anywhere">{part.text}</div>
              : (
                // Main stores the answer only when it ends, so until then there is nothing to open a link from.
                <Response key={i} onLinkClick={streaming ? undefined : (_href, index) => onOpenLink(message.id, index)}>{part.text}</Response>
              );
          }
          if (part.type === "reasoning") {
            const thinking = streaming && part.state === "streaming";
            if (part.text === "" && !thinking) return null;
            return (
              <Reasoning key={i} isStreaming={thinking}>
                <ReasoningTrigger />
                <ReasoningContent>{part.text}</ReasoningContent>
              </Reasoning>
            );
          }
          const name = toolPartName(part);
          if (name === null) return null;
          const tool = part as { type: `tool-${string}`; state: ToolState; input?: unknown; output?: unknown; errorText?: string };
          const state = shownToolState(tool.state, streaming);
          return (
            <Tool key={i}>
              <ToolHeader type={tool.type} state={state} title={toolLabel(name, state)} />
              <ToolContent className="max-h-72 overflow-auto">
                <ToolInput input={tool.input ?? {}} />
                <ToolOutput output={tool.output} errorText={tool.errorText} />
              </ToolContent>
            </Tool>
          );
        })}
      </MessageContent>
    </Message>
  );
});
ChatMessage.displayName = "ChatMessage";
