import type { DynamicToolUIPart, ToolUIPart } from "ai";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "../../../components/common/Icon";
import { cn } from "../lib/utils";
import { Badge } from "../ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { CodeBlock } from "./code-block";
import { toolName, toolText } from "./toolModel";

export type ToolState = ToolUIPart["state"];
/** "stopped" is ours: see `shownToolState`. */
type ShownState = ToolState | "stopped";

const STATES: Record<ShownState, { label: string; icon: IconName; tone: string }> = {
  "input-streaming": { label: "Pending", icon: "clock", tone: "text-muted-foreground" },
  "input-available": { label: "Running", icon: "loader", tone: "text-muted-foreground" },
  "approval-requested": { label: "Awaiting approval", icon: "clock", tone: "text-primary-text" },
  "approval-responded": { label: "Responded", icon: "check", tone: "text-muted-foreground" },
  "output-available": { label: "Completed", icon: "check", tone: "text-success" },
  "output-error": { label: "Error", icon: "warning-box", tone: "text-destructive-text" },
  "output-denied": { label: "Denied", icon: "close", tone: "text-destructive-text" },
  stopped: { label: "Stopped", icon: "square", tone: "text-muted-foreground" },
};

export const Tool = ({ className, ...props }: ComponentProps<typeof Collapsible>) => (
  <Collapsible className={cn("w-full rounded-md border bg-card", className)} {...props} />
);

export type ToolHeaderProps = Omit<ComponentProps<typeof CollapsibleTrigger>, "type"> & {
  type: ToolUIPart["type"] | DynamicToolUIPart["type"];
  state: ShownState;
  /** Shown instead of the name in `type`; give it for a dynamic tool. */
  title?: string;
};

export const ToolHeader = ({ className, title, type, state, ...props }: ToolHeaderProps) => (
  <CollapsibleTrigger className={cn("group/tool flex w-full items-center justify-between gap-4 p-3", className)} {...props}>
    <span className="flex min-w-0 items-center gap-2">
      <Icon name="tools" size={16} />
      <span className="truncate text-sm">{title ?? toolName(type)}</span>
      <Badge>
        <span className={STATES[state].tone}><Icon name={STATES[state].icon} size={12} /></span>
        {STATES[state].label}
      </Badge>
    </span>
    <span className="text-muted-foreground group-data-[state=open]/tool:rotate-180"><Icon name="chevron-down" size={16} /></span>
  </CollapsibleTrigger>
);

export const ToolContent = ({ className, ...props }: ComponentProps<typeof CollapsibleContent>) => (
  <CollapsibleContent className={cn("border-t", className)} {...props} />
);

const Section = ({ title, children, className }: { title: string; children: ReactNode; className?: string }) => (
  <div className={cn("flex flex-col gap-2 p-3", className)}>
    <div className="font-mono text-xs text-muted-foreground uppercase">{title}</div>
    {children}
  </div>
);

export const ToolInput = ({ input, className }: { input: unknown; className?: string }) => (
  <Section className={className} title="Parameters">
    <CodeBlock code={toolText(input)} />
  </Section>
);

export const ToolOutput = ({ output, errorText, className }: { output?: unknown; errorText?: string; className?: string }) => {
  if (output === undefined && !errorText) return null;
  return (
    <Section className={className} title={errorText ? "Error" : "Result"}>
      {errorText && <div className="text-sm text-destructive-text">{errorText}</div>}
      {output !== undefined && <CodeBlock code={toolText(output)} />}
    </Section>
  );
};
