import type { ComponentProps } from "react";
import { StickToBottom, useStickToBottomContext } from "use-stick-to-bottom";
import { Icon } from "../../../components/common/Icon";
import { prefersReducedMotion } from "../../../utils/reducedMotion";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";

export type ConversationProps = ComponentProps<typeof StickToBottom>;

/** The scrolling message log. It follows new text while the reader is at the bottom. Its parent must give it a height. */
export const Conversation = ({ className, ...props }: ConversationProps) => {
  const behavior = prefersReducedMotion() ? "instant" : "smooth";
  return (
    <StickToBottom
      className={cn("relative min-h-0 flex-1 overflow-y-hidden", className)}
      initial={behavior}
      resize={behavior}
      role="log"
      {...props}
    />
  );
};

export const ConversationContent = ({ className, ...props }: ComponentProps<typeof StickToBottom.Content>) => (
  <StickToBottom.Content className={cn("flex flex-col gap-6 p-4", className)} {...props} />
);

/** A "jump to the latest" button, shown only while the reader has scrolled up. Put it inside Conversation. */
export const ConversationScrollButton = ({ className, ...props }: ComponentProps<typeof Button>) => {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext();
  if (isAtBottom) return null;
  return (
    <Button
      aria-label="Scroll to the latest message"
      className={cn("absolute bottom-4 left-1/2 -translate-x-1/2", className)}
      onClick={() => void scrollToBottom()}
      size="icon"
      variant="outline"
      {...props}
    >
      <Icon name="arrow-down" size={16} />
    </Button>
  );
};
