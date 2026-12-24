import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";

// This is a portability test. It must not call an AI provider or use live secrets.
vi.mock("./_core/env", () => ({ ENV: {
  appId: "", cookieSecret: "", databaseUrl: "", oAuthServerUrl: "",
  ownerOpenId: "", isProduction: true, forgeApiUrl: "", forgeApiKey: "",
} }));
vi.mock("./_core/context", () => ({
  createContext: async ({ req, res }: { req: unknown; res: unknown }) => ({ req, res, user: null }),
}));
import app from "./vercelApi";
let server: Server;
let base: string;
beforeAll(async () => {
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

describe("Vercel API portability", () => {
  it("responds to health without authentication or exposing infrastructure data", async () => {
    const response = await fetch(`${base}/api/health`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-powered-by")).toBeNull();
    expect(await response.json()).toMatchObject({ ok: true, deployment: "vercel" });
  });
  it("keeps public anonymous tRPC auth available without a database", async () => {
    const response = await fetch(`${base}/api/trpc/auth.me`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ result: { data: { json: null } } });
  });
  it("keeps AI unavailable with no configured provider and never calls inference", async () => {
    const response = await fetch(`${base}/api/trpc/solidVision.status`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ result: { data: { json: {
      available: false, reason: "paused", model: null,
    } } } });
  });
  it("supports the actual batched tRPC URL used by the browser", async () => {
    const response = await fetch(`${base}/api/trpc/solidVision.status,auth.me?batch=1`);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toHaveLength(2);
    expect(json[0].result.data.json.available).toBe(false);
    expect(json[1].result.data.json).toBeNull();
  });
  it("returns JSON 404, never SPA HTML, for unknown API routes", async () => {
    const response = await fetch(`${base}/api/missing`);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "API route not found" });
  });
  it("routes API requests before SPA deep links and preserves the output directory", () => {
    const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
    expect(config.framework).toBe("vite");
    expect(config.outputDirectory).toBe("dist/public");
    expect(config.rewrites[0]).toEqual({ source: "/api/:path*", destination: "/api" });
    expect(config.rewrites[1].source).toContain("?!api");
    expect(config.rewrites[1].destination).toBe("/index.html");
  });
  it("deploys only the native ESM wrapper and explicitly includes the server bundle", () => {
    const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
    expect(config.functions["api/index.mjs"].includeFiles).toBe("dist/vercel-api.js");
    expect(config.functions["api/index.ts"]).toBeUndefined();
    const entry = readFileSync(new URL("../api/index.mjs", import.meta.url), "utf8");
    expect(entry).toContain('from "../dist/vercel-api.js"');
    expect(entry).not.toContain('from "../server/');
  });
});
