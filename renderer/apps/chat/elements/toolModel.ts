/** `tool-search-news` gives `search-news`; anything else is returned as it is. */
export const toolName = (type: string): string => type.replace(/^tool-/, "");

/** A tool's input or output as text: a string as it is, anything else as indented JSON. */
export const toolText = (value: unknown): string =>
  typeof value === "string" ? value : (JSON.stringify(value, null, 2) ?? "");
