import type { ComponentProps } from "react";
import { Icon } from "../../../components/common/Icon";
import { cn } from "../lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";

export const Sources = ({ className, ...props }: ComponentProps<typeof Collapsible>) => (
  <Collapsible className={cn("text-xs text-primary-text", className)} {...props} />
);

export type SourcesTriggerProps = ComponentProps<typeof CollapsibleTrigger> & { count: number };

export const SourcesTrigger = ({ className, count, children, ...props }: SourcesTriggerProps) => (
  <CollapsibleTrigger className={cn("flex items-center gap-2", className)} {...props}>
    {children ?? (
      <>
        <span>Used {count} {count === 1 ? "source" : "sources"}</span>
        <Icon name="chevron-down" size={16} />
      </>
    )}
  </CollapsibleTrigger>
);

export const SourcesContent = ({ className, ...props }: ComponentProps<typeof CollapsibleContent>) => (
  <CollapsibleContent className={cn("mt-2 flex w-fit flex-col gap-2", className)} {...props} />
);

/** One source. It is a button: the caller opens it by id (the page never navigates). */
export const Source = ({ className, title, children, ...props }: ComponentProps<"button">) => (
  <button className={cn("flex items-center gap-2 text-left hover:underline", className)} type="button" {...props}>
    {children ?? (
      <>
        <Icon name="link" size={14} />
        <span>{title}</span>
      </>
    )}
  </button>
);
