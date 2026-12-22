import type { ChatStatus } from "ai";
import type { ComponentProps, FormEvent, KeyboardEvent } from "react";
import { Icon } from "../../../components/common/Icon";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";

export type PromptInputMessage = { text: string };

export type PromptInputProps = Omit<ComponentProps<"form">, "onSubmit"> & {
  /** Not called for a blank message. The field is cleared right after (a controlled textarea is the caller's to clear). */
  onSubmit: (message: PromptInputMessage, event: FormEvent<HTMLFormElement>) => void;
};

export const PromptInput = ({ className, onSubmit, ...props }: PromptInputProps) => (
  <form
    className={cn("flex w-full flex-col overflow-hidden rounded-lg border border-control bg-card focus-within:border-ring", className)}
    onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const text = String(new FormData(form).get("message") ?? "").trim();
      if (!text) return;
      onSubmit({ text }, event);
      form.reset();
    }}
    {...props}
  />
);

export const PromptInputBody = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("flex w-full", className)} {...props} />
);

/** Enter sends, Shift+Enter breaks the line. It sends nothing while the submit button is disabled or a stop button. */
export const PromptInputTextarea = ({
  className,
  placeholder = "Ask anything",
  onKeyDown,
  ...props
}: ComponentProps<"textarea">) => {
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const submit = event.currentTarget.form?.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submit && !submit.disabled) event.currentTarget.form?.requestSubmit();
  };
  return (
    <textarea
      aria-label="Message"
      className={cn("field-sizing-content max-h-48 min-h-16 w-full resize-none bg-transparent p-3 text-sm text-foreground outline-none placeholder:text-muted-foreground", className)}
      name="message"
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      {...props}
    />
  );
};

export const PromptInputFooter = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("flex items-center justify-between gap-2 p-2", className)} {...props} />
);

export const PromptInputTools = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("flex min-w-0 items-center gap-1", className)} {...props} />
);

export const PromptInputButton = ({ variant = "ghost", size = "icon-sm", ...props }: ComponentProps<typeof Button>) => (
  <Button size={size} variant={variant} {...props} />
);

/** A plain native select, for a short list such as the profiles. */
export const PromptInputSelect = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cn("h-7 max-w-48 rounded-md border border-control bg-card px-2 text-sm text-foreground", className)} {...props} />
);

export type PromptInputSubmitProps = ComponentProps<typeof Button> & {
  status?: ChatStatus;
  /** While an answer is on its way the button is a stop button that calls this. */
  onStop?: () => void;
};

export const PromptInputSubmit = ({ status, onStop, variant = "default", size = "icon-sm", children, ...props }: PromptInputSubmitProps) => {
  const busy = status === "submitted" || status === "streaming";
  return (
    <Button
      // Two elements, not one that changes type: a click on Stop must not go on to submit the form.
      key={busy ? "stop" : "send"}
      aria-label={busy ? "Stop" : "Send"}
      onClick={busy ? onStop : undefined}
      size={size}
      type={busy ? "button" : "submit"}
      variant={variant}
      {...props}
    >
      {children ?? <Icon name={busy ? "square" : "arrow-up"} size={16} />}
    </Button>
  );
};
