// Serves plugin files for the app scheme's second host (project-ops-app://plugins/<id>/<file>). No electron import.
import { isPluginId, fileCap } from "../../shared/plugins/limits";
import { PLUGIN_HOST } from "../../shared/csp";
import { mimeFor, segmentsOf } from "./appServe";
import { readSmallBytes } from "./smallFile";

const plain = (status: number, headers: Record<string, string> = {}): Response => new Response(null, { status, headers });

/**
 * Answers GET and HEAD of exactly /<id>/main.js or /<id>/styles.css. `servable` says whether this plugin may be
 * served now and gives the file's path; the read is bounded and refuses symlinks. The page is another origin
 * of the same scheme, so the answer names it in Access-Control-Allow-Origin (never `*`).
 */
export async function servePlugin(
  rawUrl: string, method: string, pageOrigin: string, servable: (id: string, file: string) => string | null,
): Promise<Response> {
  if (method !== "GET" && method !== "HEAD") return plain(405, { Allow: "GET, HEAD" });
  let url: URL;
  try { url = new URL(rawUrl); } catch { return plain(400); }
  if (url.hostname !== PLUGIN_HOST) return plain(404);
  const parts = segmentsOf(url.pathname);
  if (!parts || parts.length !== 2) return plain(404);
  const [id, file] = parts;
  if (!isPluginId(id) || (file !== "main.js" && file !== "styles.css")) return plain(404);
  const cap = fileCap(file);
  const path = servable(id, file);
  if (cap === null || !path) return plain(404);
  let bytes: Buffer | null;
  try { bytes = await readSmallBytes(path, cap); } catch { return plain(404); }
  if (!bytes) return plain(404);
  return new Response(method === "HEAD" ? null : new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": mimeFor(file), "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": pageOrigin,
    },
  });
}
