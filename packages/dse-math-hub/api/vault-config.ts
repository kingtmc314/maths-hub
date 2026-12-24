import type { IncomingMessage, ServerResponse } from "node:http";
import { HubDataError, selectHubRows } from "../server/hub/supabase.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET") {
    res.writeHead(405, { Allow: "GET" }).end();
    return;
  }
  try {
    const [row] = await selectHubRows<{ config: unknown }>("hub_vault_config",
      new URLSearchParams({ select: "config", id: "eq.current", limit: "1" }));
    if (!row) throw new HubDataError(503, "vault-not-imported");
    const config = row.config as Record<string, unknown>;
    const { salt, iterations, catalogUrl, catalogIv } = config;
    if (typeof salt !== "string" || typeof catalogIv !== "string" || typeof catalogUrl !== "string" || iterations !== 600000
      || !/^\/api\/cipher\?asset=catalogue-[a-f0-9]{64}\.bin$/.test(catalogUrl)) {
      throw new HubDataError(503, "invalid-vault-config");
    }
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ salt, iterations, catalogUrl, catalogIv }));
  } catch (error) {
    res.writeHead(error instanceof HubDataError ? error.status : 503, {
      "Content-Type": "application/json", "Cache-Control": "no-store",
    }).end(JSON.stringify({ error: "vault-unavailable" }));
  }
}
