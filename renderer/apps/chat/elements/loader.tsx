import type { ComponentProps } from "react";
import { Icon } from "../../../components/common/Icon";
import { cn } from "../lib/utils";

export type LoaderProps = ComponentProps<"div"> & { size?: number };

export const Loader = ({ className, size = 16, ...props }: LoaderProps) => (
  <div aria-label="Waiting for the model" className={cn("inline-flex w-fit animate-spin text-muted-foreground", className)} role="status" {...props}>
    <Icon name="loader" size={size} />
  </div>
);
