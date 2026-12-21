// Seeds an Electron user-data profile for the screenshot harness (CLAUDE.md, "Verifying without a person").
//   seedProfile(dir, { light, plugins }) (CLI: node scripts/capture-seed.mjs <dir> [--light])
// Writes <dir>/work/* (real folders with a package.json), projects.json (six records), resource-links.json
// (five links in two groups plus one ungrouped), tasks.json (seven tasks across the four columns, ids 400000000000000N; one overdue, the rest due in 2027 or none)
// and, with --light, settings.json. Fixed ids and times, so runs match.
//
// Project ids (the first is the one to use in deep links, project-ops://open/projects/<id>):
//   1000000000000001  atlas-site     pinned, active, 7 tags, links, site details
//   1000000000000002  harbor-api     active, dirty git data, several stack ids
//   1000000000000003  quiet-garden   paused
//   1000000000000004  old-brochure   archived (hidden from the grid by the default status filter)
//   1000000000000005  vanished       folder does not exist, shows as missing
//   1000000000000006  scratch-notes  manual, no git
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

const T0 = Date.UTC(2026, 10, 20, 9, 0, 0); // fixed "now" for the seed
const DAY = 86_400_000;

export function seedProfile(dirPath, { light = false, plugins = false, root = process.cwd() } = {}) {
  // `root` is the repository (where plugins/ and e2e/fixtures/ live); no import.meta here, because Playwright loads this file as CommonJS.
  const dir = resolve(dirPath);
  const work = join(dir, "work");

  const folders = {
    "atlas-site": join(work, "clients", "atlas-site"),
    "harbor-api": join(work, "harbor-api"),
    "quiet-garden": join(work, "quiet-garden"),
    "old-brochure": join(work, "old-brochure"),
    "vanished": join(work, "vanished-does-not-exist"),
    "scratch-notes": join(work, "scratch-notes"),
  };
  for (const [name, p] of Object.entries(folders)) {
    if (name === "vanished") continue;
    mkdirSync(p, { recursive: true });
    writeFileSync(join(p, "package.json"), JSON.stringify({ name, description: `Seeded ${name}` }) + "\n");
  }

  const noLinks = { repo: null, site: null, docs: null };
  const noSite = { client: "", hosting: "", launchDate: null, services: [], notes: "" };
  // A deterministic year of commit days ending `fromDays` before T0: weekdays busier, a few quiet stretches.
  const commitDays = (seed, density, fromDays = 0, spanDays = 360) => {
    const out = [];
    let x = seed;
    for (let i = spanDays; i >= fromDays; i--) {
      x = (x * 1103515245 + 12345) % 2147483648;
      const d = new Date(T0 - i * DAY);
      const weekday = d.getUTCDay() % 6 !== 0;
      const r = x / 2147483648;
      if (r < density * (weekday ? 1 : 0.3)) out.push([d.toISOString().slice(0, 10), 1 + Math.floor(((x >> 8) % 1000) / 1000 * 6)]);
    }
    return out;
  };
  const scan = (name, over = {}) => ({
    name, description: null, repoUrl: null, branch: null, lastCommitAt: null, dirty: null, stack: ["node"], scannedAt: T0, ...over,
  });
  const rec = (id, i, path, over) => ({
    id, createdAt: T0 - (30 - i) * DAY, updatedAt: T0 - (10 - i) * DAY, path,
    origin: "manual", rootId: null, missing: false, hidden: false, name: null, description: null,
    category: "", tags: [], status: "active", pinned: false, site: noSite, links: noLinks, lastOpenedAt: null,
    scan: scan("x"), ...over,
  });

  const projects = [
    rec("1000000000000001", 1, folders["atlas-site"], {
      origin: "scan", name: "Atlas site", description: "Marketing site for the Atlas rebrand.",
      category: "Clients", tags: ["web", "astro", "client", "launch", "seo", "design", "2026"],
      pinned: true, lastOpenedAt: T0 - 2 * 3_600_000,
      links: { repo: "https://github.com/example/atlas-site", site: "https://atlas.example.com/", docs: "https://docs.example.com/atlas" },
      site: { client: "Atlas Coffee", hosting: "Netlify", launchDate: "2026-12-05", services: ["Design", "Build", "SEO"], notes: "Launch call on Friday.\nDNS is with the client." },
      scan: scan("atlas-site", { description: "Seeded atlas-site", repoUrl: "https://github.com/example/atlas-site", branch: "main", lastCommitAt: T0 - 3 * DAY, dirty: false, stack: ["node", "astro", "typescript"], commitDays: commitDays(7, 0.35, 3) }),
    }),
    rec("1000000000000002", 2, folders["harbor-api"], {
      origin: "scan", category: "Tools", tags: ["api", "node"], lastOpenedAt: T0 - DAY,
      scan: scan("harbor-api", { description: "Harbor service API", repoUrl: "https://github.com/example/harbor-api", branch: "main", lastCommitAt: T0 - 2 * 3_600_000, dirty: true, stack: ["node", "typescript", "docker", "postgres"], commitDays: commitDays(11, 0.5, 0, 200) }),
    }),
    rec("1000000000000003", 3, folders["quiet-garden"], {
      origin: "scan", status: "paused", category: "Personal", tags: ["blog"], lastOpenedAt: T0 - 4 * DAY,
      scan: scan("quiet-garden", { branch: "main", lastCommitAt: T0 - 40 * DAY, dirty: false, stack: ["node", "vite"], commitDays: commitDays(3, 0.25, 40) }),
    }),
    rec("1000000000000004", 4, folders["old-brochure"], {
      origin: "scan", status: "archived", category: "Clients", tags: ["legacy"],
      scan: scan("old-brochure", { branch: "master", lastCommitAt: T0 - 400 * DAY, dirty: false, stack: ["html"] }),
    }),
    rec("1000000000000005", 5, folders["vanished"], {
      origin: "scan", missing: true, category: "Personal", tags: ["moved"],
      scan: scan("vanished-does-not-exist", { branch: "main", lastCommitAt: T0 - 90 * DAY, dirty: false }),
    }),
    rec("1000000000000006", 6, folders["scratch-notes"], {
      scan: scan("scratch-notes", { stack: ["node"] }),
    }),
  ];

  const link = (n, name, url, group) => ({ id: `200000000000000${n}`, createdAt: T0 - n * DAY, updatedAt: T0 - n * DAY, name, url, group });
  const links = [
    link(1, "Netlify", "https://app.netlify.com/", "Hosting"),
    link(2, "Cloudflare", "https://dash.cloudflare.com/", "Hosting"),
    link(3, "Namecheap", "https://www.namecheap.com/", "Domains"),
    link(4, "Google Search Console", "https://search.google.com/search-console", "Domains"),
    link(5, "Plausible", "https://plausible.io/", "Domains"),
    link(6, "Status page", "https://status.example.com/", ""),
  ];

  const task = (n, status, title, over = {}) => ({
    id: `400000000000000${n}`, createdAt: T0 - n * DAY, updatedAt: T0 - n * DAY,
    title, notes: "", status, priority: "normal", due: null, tags: [], projectId: null, ...over,
  });
  const tasks = [
    task(1, "doing", "Final copy review with the client", { projectId: "1000000000000001", priority: "high", due: "2027-01-15", tags: ["copy"], notes: "Two rounds agreed.\nHome and About first." }),
    task(2, "todo", "Set up redirects from the old domain", { projectId: "1000000000000001", due: new Date(T0 - 5 * DAY).toISOString().slice(0, 10), tags: ["seo"] }),   // overdue: 5 days before the seed time, always past
    task(3, "todo", "Rotate the staging API keys", { projectId: "1000000000000002", priority: "high", tags: ["security"] }),
    task(4, "backlog", "Add rate limiting to the public endpoints", { projectId: "1000000000000002" }),
    task(5, "backlog", "Try a lighter photo gallery", { projectId: "1000000000000003", priority: "low", tags: ["idea"] }),
    task(6, "todo", "Renew the Cloudflare plan", { due: "2027-01-10", tags: ["admin"] }),                                        // no project
    task(7, "done", "Write the deployment notes", { projectId: "1000000000000002" }),
  ];

  const put = (file, data) => writeFileSync(join(dir, file), JSON.stringify(data) + "\n");
  mkdirSync(dir, { recursive: true });
  put("projects.json", { version: 1, items: projects });
  put("resource-links.json", { version: 1, items: links });
  put("tasks.json", { version: 1, items: tasks });
  if (plugins) {
    // The theme pack's manifest and the e2e fixture plugin, as installed folders (each file named, no directory copy).
    const install = (id, from, files) => {
      const to = join(dir, "plugins", id);
      mkdirSync(to, { recursive: true });
      for (const f of files) copyFileSync(join(resolve(root), from, f), join(to, f));
    };
    install("theme-pack", "plugins/theme-pack", ["manifest.json"]);
    install("hello", "e2e/fixtures/plugins/hello", ["manifest.json", "main.js"]);
  }
  if (light) put("settings.json", { version: 1, values: { mode: "light" } });
}
