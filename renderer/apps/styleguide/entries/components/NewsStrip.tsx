import { NewsStrip, type NewsStripItem } from "../../../../components/common/NewsStrip";
import type { CatalogueEntry } from "../../types";

const RELEASES: NewsStripItem[] = [
  { id: "r1", label: "Release", text: "Node.js 24.3.0 released", meta: "2 hours ago", tone: "accent" },
  { id: "r2", label: "Release", text: "PHP 8.5.1 is available", meta: "yesterday", tone: "accent" },
  { id: "r3", label: "Status", text: "Cloudflare: all systems operational", meta: "today", tone: "success" },
  { id: "r4", label: "Notice", text: "Netlify: build image update on Monday", meta: "3 days ago" },
  { id: "r5", label: "Release", text: "Vite 8.1 released", meta: "last week", tone: "accent" },
];

const INCIDENT: NewsStripItem[] = [
  { id: "i1", label: "Incident", text: "GitHub: Degraded performance for Actions", meta: "20 minutes ago", tone: "danger" },
  ...RELEASES,
];

const noop = () => {};

export const entry = {
  id: "news-strip",
  title: "NewsStrip",
  family: "feedback",
  source: "renderer/components/common/NewsStrip.tsx",
  exports: ["NewsStrip"],
  purpose: "A one-line tape of service news: a fixed lead block and its pause button, then items sliding right to left at a constant speed. With an open incident the lead turns danger with hazard stripes. It knows nothing about news sources.",
  useFor: [
    "The strip in the footer on every screen, left of the title block (the shell).",
    "A short run of one-line announcements the owner can open.",
  ],
  notFor: [
    "Anything the owner must act on now: use a Toast or a Needs attention row.",
    "A list to read or filter: use List or Ledger.",
  ],
  snippet: "<NewsStrip lead={{ text: \"News\" }} items={items} onOpen={open} onLead={openNews} />",
  specimens: [
    { label: "Quiet, releases", wide: true, render: () => <NewsStrip lead={{ text: "News" }} items={RELEASES} onOpen={noop} onLead={noop} /> },
    { label: "Alert, open incident", wide: true, render: () => <NewsStrip lead={{ text: "Incident", tone: "danger", alert: true }} items={INCIDENT} onOpen={noop} onLead={noop} /> },
    { label: "One short item, does not scroll", wide: true, render: () => <NewsStrip lead={{ text: "News" }} items={RELEASES.slice(0, 1)} onOpen={noop} /> },
    { label: "No items renders nothing", render: () => <div className="hint">An empty list draws no strip and takes no height.</div> },
  ],
  notes: [
    "The strip is the one deliberate exception to motion only in answer to an action. It holds while the pointer is over it or focus is inside it, and the pause button holds it (aria-pressed).",
    "Under prefers-reduced-motion it does not animate: one copy of the items in a row you scroll by hand, and no pause button.",
    "The track loops by rendering the list twice (the second copy is aria-hidden and out of the tab order); content narrower than the viewport is not duplicated.",
    "Speed is constant (newsStripModel.ts, STRIP_SPEED); the region is a labelled section, not a live region.",
    "Styles are in renderer/styles/newsStrip.css.",
  ],
} satisfies CatalogueEntry;
