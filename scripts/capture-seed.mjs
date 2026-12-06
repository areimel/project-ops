// Seeds an Electron user-data profile for the screenshot harness (CLAUDE.md, "Verifying without a person").
//   node scripts/capture-seed.mjs <dir> [--light]
// Writes <dir>/work/* (real folders with a package.json), projects.json (six records), resource-links.json
// (five links in two groups plus one ungrouped), dashboard-notes.json (three to-dos, one done, and a note),
// tasks.json (seven tasks across the four columns, ids 400000000000000N; one overdue, the rest due in 2027 or none)
// and, with --light, settings.json. Fixed ids and times, so runs match.
// The data lives in scripts/lib/seed.mjs (project ids are listed there; the first, 1000000000000001, is atlas-site).
import { resolve } from "node:path";
import { seedProfile } from "./lib/seed.mjs";

const args = process.argv.slice(2);
const light = args.includes("--light");
const dirArg = args.find((a) => !a.startsWith("--"));
if (!dirArg) {
  console.error("usage: node scripts/capture-seed.mjs <dir> [--light]");
  process.exit(2);
}
const dir = resolve(dirArg);
seedProfile(dir, { light });
console.log(`profile: ${dir}`);
console.log("first project id: 1000000000000001");
