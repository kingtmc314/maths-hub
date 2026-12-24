import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { HubDataError, selectHubRows } from "../server/hub/supabase.js";

/** Only opaque, allowlisted encrypted GitHub Release assets can be streamed. */
export const assetNamePattern = /^(?:pdf|catalogue)-[a-f0-9]{64}\.bin$/;
export const maxDuration = 300;

export function isAllowedReleaseUrl(value: string, name: string): boolean {
  try {
    const url = new URL(value);
    const repo = process.env.GITHUB_ASSET_REPOSITORY || "kingtmc314/dse-math-hub";
    return url.protocol === "https:" && url.hostname === "github.com" && !url.username && !url.password
      && !url.search && !url.hash
      && url.pathname.startsWith(`/${repo}/releases/download/`)
      && url.pathname.split("/").length === 7
      && url.pathname.endsWith(`/${name}`);
  } catch { return false; }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const asset = new URL(req.url || "/", "https://local.invalid").searchParams.get("asset") || "";
  if (!assetNamePattern.test(asset)) {
    res.writeHead(400, { "Cache-Control": "no-store" }).end("invalid-asset");
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 285000);
  res.on("close", () => { if (!res.writableFinished) controller.abort(); });
  try {
    const [row] = await selectHubRows<{ github_url: string; cipher_sha256: string; bytes: number }>("hub_assets",
      new URLSearchParams({ select: "github_url,cipher_sha256,bytes", name: `eq.${asset}`, limit: "1" }));
    if (!row) throw new HubDataError(404, "asset-not-found");
    if (!isAllowedReleaseUrl(row.github_url, asset)) throw new HubDataError(502, "invalid-asset-source");
    const upstream = await fetch(row.github_url, { signal: controller.signal, redirect: "follow" });
    if (!upstream.ok || !upstream.body) throw new HubDataError(502, "github-asset-unavailable");
    const length = upstream.headers.get("content-length");
    if (length && Number(length) !== row.bytes) throw new HubDataError(502, "asset-size-mismatch");
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "X-Hub-Asset-Source": "github-release",
      ETag: `"${row.cipher_sha256}"`,
    });
    if (req.method === "HEAD") { await upstream.body.cancel(); res.end(); return; }
    // Do not buffer or set Content-Length: streaming avoids Vercel's 4.5-MB buffered-response limit.
    await pipeline(Readable.fromWeb(upstream.body as import("node:stream/web").ReadableStream), res, { signal: controller.signal });
  } catch (error) {
    if (res.headersSent) res.destroy();
    else res.writeHead(error instanceof HubDataError ? error.status : 502, {
      "Content-Type": "text/plain", "Cache-Control": "no-store",
    }).end("asset-unavailable");
  } finally { clearTimeout(timer); }
}
