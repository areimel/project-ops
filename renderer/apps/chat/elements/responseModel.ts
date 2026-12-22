/** Pure parts of the Response renderer. */

// Shared with main, which counts a message's links the same way.
export { isHttpsHref } from "../../../../shared/ai/chatLinks";

/** The language of a fenced block, from the `language-xx` class markdown gives it. "" when it has none. */
export const codeLanguage = (className: string | undefined): string => /(?:^|\s)language-(\S+)/.exec(className ?? "")?.[1] ?? "";
