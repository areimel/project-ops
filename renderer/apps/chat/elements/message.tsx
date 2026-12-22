import type { UIMessage } from "ai";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export type MessageProps = ComponentProps<"div"> & { from: UIMessage["role"] };

export const Message = ({ className, from, ...props }: MessageProps) => (
  <div
    className={cn("group flex w-full flex-col gap-2", from === "user" ? "is-user ml-auto max-w-[85%] items-end" : "is-assistant", className)}
    data-role={from}
    {...props}
  />
);

/** The body of a message. It is also the scope a Response counts its links in (`data-link-scope`). */
export const MessageContent = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    className={cn(
      "flex w-fit max-w-full min-w-0 flex-col gap-2 overflow-hidden text-sm",
      "group-[.is-user]:rounded-lg group-[.is-user]:border group-[.is-user]:border-border group-[.is-user]:bg-secondary group-[.is-user]:px-4 group-[.is-user]:py-3",
      "group-[.is-assistant]:w-full",
      className,
    )}
    data-link-scope=""
    {...props}
  />
);
