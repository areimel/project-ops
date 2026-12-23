import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/utils";

export type CodeBlockProps = ComponentProps<"div"> & {
  code: ReactNode;
  language?: string;
};

/** Plain monospaced code: no highlighter (the upstream one needs WebAssembly, which the CSP refuses). */
export const CodeBlock = ({ code, language, className, ...props }: CodeBlockProps) => (
  <div className={cn("relative w-full overflow-hidden rounded-md border bg-muted", className)} {...props}>
    {language && (
      <div className="border-b px-3 py-1 font-mono text-xs text-muted-foreground">{language}</div>
    )}
    <pre className="m-0 overflow-x-auto p-3 font-mono text-xs text-foreground">
      <code>{code}</code>
    </pre>
  </div>
);
