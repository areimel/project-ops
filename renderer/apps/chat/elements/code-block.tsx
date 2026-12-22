import type { ComponentProps, ReactNode } from "react";
import { Icon } from "../../../components/common/Icon";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";

export type CodeBlockProps = ComponentProps<"div"> & {
  code: ReactNode;
  language?: string;
  /** Given, a copy button shows. The caller copies (main owns the clipboard; the page has no permission for it). */
  onCopy?: () => void;
};

/** Plain monospaced code: no highlighter (the upstream one needs WebAssembly, which the CSP refuses). */
export const CodeBlock = ({ code, language, onCopy, className, ...props }: CodeBlockProps) => (
  <div className={cn("relative w-full overflow-hidden rounded-md border bg-muted", className)} {...props}>
    {(language || onCopy) && (
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1 font-mono text-xs text-muted-foreground">
        <span>{language}</span>
        {onCopy && (
          <Button aria-label="Copy code" onClick={onCopy} size="icon-sm" title="Copy code" variant="ghost">
            <Icon name="copy" size={14} />
          </Button>
        )}
      </div>
    )}
    <pre className="m-0 overflow-x-auto p-3 font-mono text-xs text-foreground">
      <code>{code}</code>
    </pre>
  </div>
);
