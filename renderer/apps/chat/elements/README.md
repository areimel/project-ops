# Chat elements (vendored AI Elements)

Copied and adapted from [Vercel AI Elements](https://ai-sdk.dev/elements) (Apache-2.0) and, for the primitives in
`../ui/`, the shadcn/ui pattern (MIT). Source: the registry JSON at `https://registry.ai-sdk.dev/<name>.json`,
fetched with curl on 2026-12-22 (its `registry/default/ai-elements/` files; no version number is published).
The CLI was not used, so there is no `components.json`. The registry has no `response` component: `response.tsx`
replaces upstream's `MessageResponse`. The files are ours now; an update is a manual merge.

## Exports

Import from the file; there is no barrel. The stylesheet is `../tailwind.css`, and everything must sit inside an
element with class `chat-root`.

| File | Export | Use |
| --- | --- | --- |
| `conversation` | `Conversation` | `<Conversation>…</Conversation>` in a flex column with a height |
| | `ConversationContent` | `<ConversationContent>{messages}</ConversationContent>` |
| | `ConversationEmptyState` | `<ConversationEmptyState title="…" description="…" icon={…} />` |
| | `ConversationScrollButton` | `<ConversationScrollButton />` inside `Conversation` |
| `message` | `Message` | `<Message from="user">` (`role` of a `UIMessage`) |
| | `MessageContent` | `<MessageContent>…</MessageContent>`; the scope links are counted in |
| | `MessageActions`, `MessageAction` | `<MessageAction label="Copy" onClick={…}><Icon name="copy" size={14} /></MessageAction>` |
| `response` | `Response` | `<Response onLinkClick={(href, index) => …}>{markdown}</Response>` |
| `prompt-input` | `PromptInput` | `<PromptInput onSubmit={({ text }) => send(text)}>` |
| | `PromptInputBody`, `PromptInputTextarea` | `<PromptInputBody><PromptInputTextarea /></PromptInputBody>` |
| | `PromptInputFooter`, `PromptInputTools` | the row under the field; tools on the left |
| | `PromptInputButton`, `PromptInputSelect` | an icon button; a native `<select>` (the profile picker) |
| | `PromptInputSubmit` | `<PromptInputSubmit status={status} onStop={stop} />` |
| `reasoning` | `Reasoning`, `ReasoningTrigger`, `ReasoningContent` | `<Reasoning isStreaming={…}><ReasoningTrigger /><ReasoningContent>{text}</ReasoningContent></Reasoning>` |
| `tool` | `Tool`, `ToolHeader`, `ToolContent`, `ToolInput`, `ToolOutput` | `<Tool><ToolHeader type={part.type} state={part.state} /><ToolContent><ToolInput input={part.input} /><ToolOutput output={part.output} errorText={part.errorText} /></ToolContent></Tool>` |
| `sources` | `Sources`, `SourcesTrigger`, `SourcesContent`, `Source` | `<Source title="…" onClick={…} />` |
| `suggestion` | `Suggestions`, `Suggestion` | `<Suggestion suggestion="…" onClick={(text) => send(text)} />` |
| `code-block` | `CodeBlock` | `<CodeBlock code={…} language="ts" onCopy={…} />` |
| `loader` | `Loader` | `<Loader />` while `status === "submitted"` |

## Links, images and HTML in model text

- The page never navigates. With `onLinkClick`, each **https** link is a button; without it, and for every other
  scheme or a relative address, the link is plain text.
- `index` is the link's place among the https links of the enclosing `MessageContent` (every `Response` in it, in
  document order), from 0. It is meant for `ai:chat-open-link(messageId, index)`: main must count the same way over
  the message's text parts. That means markdown, reference and bare `https://` links; not code, images or HTML.
  A `Response` in `ReasoningContent` gets no handler, so its links are not counted.
- Images are never loaded: the alt text shows.
- Raw HTML is shown as text (streamdown runs with its sanitize plugin only, without `rehype-raw`).

## What was changed

- `lucide-react` icons are Pixelarticons through the app's `Icon`; `"use client"` and the `@/` alias are gone.
- **Removed:** attachments and file upload, paste and drop of files, speech input, web search, action menus, hover
  cards, command and tab pieces, the model selector (a native select remains), message branches, image parts.
- **Removed dependencies:** `shiki` (its WebAssembly is refused by the CSP; code is plain monospace), `motion`
  (the shimmer is `animate-pulse`), `nanoid`, `@radix-ui/react-use-controllable-state`, radix slot, tooltip
  (`title` instead), scroll area (suggestions wrap), select and dropdown menu.
- Streamdown's mermaid, math and code plugins are not installed, its controls and link dialog are off, and its own
  Tailwind classes are not generated: `../chat.css` styles the markdown.
- `Reasoning` starts closed for a stored message (upstream opened it, then closed it after a second).
- The copy button shows only with `onCopy`: the page has no clipboard permission, so main should write it.

## Theme bridge (`../tailwind.css`)

| Tailwind / shadcn colour | App token |
| --- | --- |
| `background`, `foreground` | `--bg`, `--text` |
| `card`, `popover`, `muted` | `--surface` |
| `secondary`, `accent` (hover surface) | `--surface-raised` |
| `muted-foreground` | `--text-muted` |
| `primary`, `primary-foreground`, `primary-text` | `--accent`, `--accent-ink`, `--accent-text` |
| `destructive`, `destructive-foreground`, `destructive-text` | `--danger`, `--danger-ink`, `--danger-text` |
| `success` | `--success` |
| `border`, `input` | `--line` |
| `control` (control borders) | `--control-border` |
| `ring` | `--focus` |
| all radii | 2px |
| `font-sans`, `font-mono`; `text-xs`, `text-sm`, `text-base` | `--font-text`, `--font-mono`; `--fs-xs`, `--fs-sm`, `--fs-md` |

The default palette is switched off (`--color-*: initial`), so `bg-white` or `text-zinc-500` produce nothing. Use
`-text` colours for text and the plain ones for fills.

## Gotchas

- **No preflight.** Only what `chat.css` resets is reset. A new element (a list, a table) may show browser defaults.
- **Cascade layers.** The app's CSS is unlayered and would beat layered utilities, so the utilities are not in a
  layer. They are nested in `:where(.chat-root)`: nothing leaks out, and each has one class of specificity, which
  beats the app's element rules (`button`, `a`, `h1`, `svg`) and `chat.css`'s zero-specificity reset. An app
  *class* rule (`.btn`) can still tie with a utility, so do not mix the two on one element.
- A utility does not apply to the `.chat-root` element itself, only inside it, so the demo's `flex h-full flex-col`
  on the root does nothing: give the root its layout with its own class.
- Anything portalled to `document.body` is outside `.chat-root` and gets no utilities.
- Classes are generated from `.ts` and `.tsx` files under `renderer/apps/chat/` only.
- Tailwind emits an `@layer properties` fallback setting `--tw-*` variables on `*` for old engines. It is inert here.
