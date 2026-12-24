import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, request as httpRequest, type Server } from "node:http";
import cipher, { assetNamePattern, isAllowedReleaseUrl } from "./cipher";
import statistics from "./statistics";
import vaultConfig from "./vault-config";

const name = `pdf-${"a".repeat(64)}.bin`;
const release = `https://github.com/kingtmc314/dse-math-hub/releases/download/vault-2026-12-07/${name}`;
const servers: Server[] = [];

afterEach(async () => {
  vi.unstubAllGlobals(); vi.unstubAllEnvs();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
});

async function call(handler: typeof cipher, path: string, method = "GET") {
  const server = createServer((req, res) => { void handler(req, res); });
  servers.push(server);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  return new Promise<{ status: number; headers: import("node:http").IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port: address.port, path, method }, res => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(Buffer.from(chunk)));
      res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("error", reject); req.end();
  });
}
function database() {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_ANON_KEY", "public-read-key");
}

describe("allowlisted ciphertext API", () => {
  it("accepts only SHA-named PDF/catalogue ciphertexts", () => {
    expect(assetNamePattern.test(name)).toBe(true);
    expect(assetNamePattern.test(`catalogue-${"b".repeat(64)}.bin`)).toBe(true);
    for (const bad of ["../../private.pdf", "teacher.zip", "https://evil.test", "password", "pdf-abc.bin"]) expect(assetNamePattern.test(bad)).toBe(false);
  });
  it("rejects foreign repositories, credentials, query strings, and path tricks", () => {
    expect(isAllowedReleaseUrl(release, name)).toBe(true);
    for (const bad of [release.replace("kingtmc314", "foreign"), release.replace("github.com", "evil.test"), `${release}?token=secret`, release.replace("https://", "https://user:pass@"), release.replace("/vault-2026-12-07/", "/extra/tag/")]) expect(isAllowedReleaseUrl(bad, name)).toBe(false);
  });
  it("does not contact database or arbitrary URLs for invalid identifiers", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await call(cipher, "/api/cipher?asset=../../secret.pdf")).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects writes", async () => { expect((await call(cipher, `/api/cipher?asset=${name}`, "POST")).status).toBe(405); });
  it("fails closed for unknown assets", async () => {
    database(); vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("[]")));
    expect((await call(cipher, `/api/cipher?asset=${name}`)).status).toBe(404);
  });
  it("streams a payload larger than 4.5 MB without Content-Length", async () => {
    database();
    const payload = Buffer.alloc(6 * 1024 * 1024, 23);
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([{ github_url: release, cipher_sha256: "a".repeat(64), bytes: payload.length }])))
      .mockResolvedValueOnce(new Response(payload, { headers: { "content-length": String(payload.length) } }));
    vi.stubGlobal("fetch", fetcher);
    const result = await call(cipher, `/api/cipher?asset=${name}`);
    expect(result.status).toBe(200); expect(result.body.equals(payload)).toBe(true);
    expect(result.headers["content-length"]).toBeUndefined();
    expect(result.headers["transfer-encoding"]).toBe("chunked");
    const query = new URL(fetcher.mock.calls[0][0]);
    expect(query.searchParams.get("limit")).toBe("1");
    expect(query.searchParams.get("select")).toBe("github_url,cipher_sha256,bytes");
  });
  it("rejects changed upstream file size before streaming", async () => {
    database(); vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([{ github_url: release, cipher_sha256: "a".repeat(64), bytes: 99 }])))
      .mockResolvedValueOnce(new Response("wrong", { headers: { "content-length": "5" } })));
    expect((await call(cipher, `/api/cipher?asset=${name}`)).status).toBe(502);
  });
});

describe("public data APIs", () => {
  it("returns a full Supabase snapshot with actual source metadata", async () => {
    database(); const data = { paper1: { "2026": [{ q: "1", pct: 77 }] } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify([{ data, sha256: "c".repeat(64), updated_at: "2026-12-07T00:00:00Z" }]))));
    const result = await call(statistics, "/api/statistics");
    expect(result.status).toBe(200); expect(JSON.parse(result.body.toString())).toEqual({ data, sha256: "c".repeat(64), updatedAt: "2026-12-07T00:00:00Z", source: "supabase" });
  });
  it("does not return service credentials or extra config fields", async () => {
    database(); const config = { salt: "salt", iterations: 600000, catalogIv: "iv", catalogUrl: `/api/cipher?asset=catalogue-${"b".repeat(64)}.bin`, forbidden: "not-returned" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify([{ config }]))));
    const result = await call(vaultConfig, "/api/vault-config");
    expect(result.status).toBe(200); expect(JSON.parse(result.body.toString())).not.toHaveProperty("forbidden");
  });
  it("returns a usable explicit 503 when database is not configured", async () => {
    vi.stubEnv("SUPABASE_URL", ""); vi.stubEnv("SUPABASE_ANON_KEY", ""); vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    expect((await call(statistics, "/api/statistics")).status).toBe(503);
  });
});
