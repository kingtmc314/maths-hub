import type { IncomingMessage, ServerResponse } from "node:http";
import { HubDataError, selectHubRows } from "../server/hub/supabase.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  try {
    const [row] = await selectHubRows<{ data: unknown; sha256: string; updated_at: string }>(
      "hub_statistics",
      new URLSearchParams({ select: "data,sha256,updated_at", id: "eq.current", limit: "1" }),
    );
    if (!row) throw new HubDataError(503, "statistics-not-imported");
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=60",
      "X-Content-Type-Options": "nosniff",
      "X-Hub-Data-Source": "supabase",
      ETag: `"${row.sha256}"`,
    });
    res.end(req.method === "HEAD" ? undefined : JSON.stringify({
      data: row.data, sha256: row.sha256, updatedAt: row.updated_at, source: "supabase",
    }));
  } catch (error) {
    res.writeHead(error instanceof HubDataError ? error.status : 503, {
      "Content-Type": "application/json", "Cache-Control": "no-store",
    }).end(JSON.stringify({ error: "statistics-unavailable" }));
  }
}
