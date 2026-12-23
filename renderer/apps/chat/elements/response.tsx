import { createContext, memo, useContext, type ComponentProps } from "react";
import { defaultRehypePlugins, Streamdown, type StreamdownProps } from "streamdown";
import { cn } from "../lib/utils";
import { CodeBlock } from "./code-block";
import { codeLanguage, isHttpsHref } from "./responseModel";

/** Called instead of navigating. `index` counts the https links of the enclosing MessageContent, from 0. */
export type LinkClickHandler = (href: string, index: number) => void;

const LinkClickContext = createContext<LinkClickHandler | undefined>(undefined);

const LINK = "[data-chat-link]";

const ResponseLink = ({ href, children }: ComponentProps<"a">) => {
  const onLinkClick = useContext(LinkClickContext);
  if (!onLinkClick || !isHttpsHref(href)) return <span>{children}</span>;
  return (
    // A button, not an anchor: there is nothing to navigate to, drag or middle-click.
    <button
      className="chat-link"
      data-chat-link=""
      onClick={(e) => {
        const scope = e.currentTarget.closest("[data-link-scope]") ?? e.currentTarget.closest(".chat-markdown");
        onLinkClick(href, scope ? [...scope.querySelectorAll(LINK)].indexOf(e.currentTarget) : 0);
      }}
      title={href}
      type="button"
    >
      {children}
    </button>
  );
};

const ResponseImage = ({ alt }: ComponentProps<"img">) => <span className="text-muted-foreground">{alt || "Image"}</span>;

const ResponseCode = ({ className, children, ...props }: ComponentProps<"code">) =>
  // streamdown marks a fenced block's <code> with data-block; inline code has no mark.
  "data-block" in props
    ? <CodeBlock code={children} language={codeLanguage(className)} />
    : <code className="chat-inline-code">{children}</code>;

// Cast: streamdown types the map with an index signature that no typed element component satisfies.
const components = { a: ResponseLink, img: ResponseImage, code: ResponseCode } as unknown as StreamdownProps["components"];

// Sanitize only, without rehype-raw: HTML in a model's answer is shown as text, never built.
const rehypePlugins = [defaultRehypePlugins.sanitize!];

export type ResponseProps = {
  /** Markdown. */
  children: string;
  className?: string;
  /** Without it, links are plain text. The page never navigates either way. */
  onLinkClick?: LinkClickHandler;
};

export const Response = memo(({ children, className, onLinkClick }: ResponseProps) => (
  <LinkClickContext.Provider value={onLinkClick}>
    <Streamdown
      className={cn("chat-markdown", className)}
      components={components}
      controls={false}
      lineNumbers={false}
      linkSafety={{ enabled: false }}
      rehypePlugins={rehypePlugins}
    >
      {children}
    </Streamdown>
  </LinkClickContext.Provider>
));
Response.displayName = "Response";
