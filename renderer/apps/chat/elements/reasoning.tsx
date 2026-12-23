import { createContext, useContext, useEffect, useRef, useState, type ComponentProps } from "react";
import { Icon } from "../../../components/common/Icon";
import { cn } from "../lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { Response } from "./response";

type ReasoningState = { isStreaming: boolean; isOpen: boolean; duration: number | undefined };

const ReasoningContext = createContext<ReasoningState | null>(null);

const useReasoning = (): ReasoningState => {
  const state = useContext(ReasoningContext);
  if (!state) throw new Error("Reasoning parts must be inside <Reasoning>");
  return state;
};

export type ReasoningProps = ComponentProps<typeof Collapsible> & { isStreaming?: boolean; duration?: number };

/** A model's thinking. Closed for stored messages; opens while it streams and closes when the stream ends. */
export const Reasoning = ({ className, isStreaming = false, duration, defaultOpen, ...props }: ReasoningProps) => {
  const [isOpen, setOpen] = useState(defaultOpen ?? isStreaming);
  const [timed, setTimed] = useState<number>();
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (isStreaming) {
      startedAt.current ??= Date.now();
      setOpen(true);
    } else if (startedAt.current !== null) {
      setTimed(Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)));
      startedAt.current = null;
      setOpen(false);
    }
  }, [isStreaming]);

  return (
    <ReasoningContext.Provider value={{ isStreaming, isOpen, duration: duration ?? timed }}>
      <Collapsible className={cn("w-full", className)} onOpenChange={setOpen} open={isOpen} {...props} />
    </ReasoningContext.Provider>
  );
};

export const ReasoningTrigger = ({ className, children, ...props }: ComponentProps<typeof CollapsibleTrigger>) => {
  const { isStreaming, isOpen, duration } = useReasoning();
  return (
    <CollapsibleTrigger className={cn("flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground", className)} {...props}>
      {children ?? (
        <>
          <Icon name="lightbulb" size={16} />
          <span className={cn(isStreaming && "animate-pulse")}>
            {isStreaming ? "Thinking..." : duration === undefined ? "Reasoning" : `Thought for ${duration} s`}
          </span>
          <Icon name={isOpen ? "chevron-up" : "chevron-down"} size={16} />
        </>
      )}
    </CollapsibleTrigger>
  );
};

export type ReasoningContentProps = Omit<ComponentProps<typeof CollapsibleContent>, "children"> & { children: string };

export const ReasoningContent = ({ className, children, ...props }: ReasoningContentProps) => (
  <CollapsibleContent className={cn("mt-2 border-l-2 pl-3 text-sm text-muted-foreground", className)} {...props}>
    <Response>{children}</Response>
  </CollapsibleContent>
);
