import type { ComponentProps } from "react";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";

export const Suggestions = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("flex w-full flex-wrap items-center gap-2", className)} {...props} />
);

export type SuggestionProps = Omit<ComponentProps<typeof Button>, "onClick"> & {
  suggestion: string;
  onClick?: (suggestion: string) => void;
};

export const Suggestion = ({ suggestion, onClick, variant = "outline", size = "sm", children, ...props }: SuggestionProps) => (
  <Button onClick={() => onClick?.(suggestion)} size={size} variant={variant} {...props}>
    {children ?? suggestion}
  </Button>
);
