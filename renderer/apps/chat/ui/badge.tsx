import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export const Badge = ({ className, ...props }: ComponentProps<"span">) => (
  <span
    className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground", className)}
    {...props}
  />
);
