import assert from "node:assert/strict";
import { createServer } from "node:http";

// A current finite portability check, never a provider/inference call.
for (const name of ["SOLID_VISION_ENABLED", "BUILT_IN_FORGE_API_KEY", "BUILT_IN_FORGE_API_URL", "DATABASE_URL", "JWT_SECRET", "OAUTH_SERVER_URL", "SOLID_VISION_MODEL_ID", "SOLID_VISION_GATEWAY_MODEL_ID", "AI_GATEWAY_API_KEY", "VERCEL", "VERCEL_OIDC_TOKEN"]) {
  delete process.env[name];
}
const { default: app } = await import("../api/index.mjs");
const server = createServer(app);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
try {
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);
  const status = await fetch(`${base}/api/trpc/solidVision.status`);
  assert.equal(status.status, 200);
  assert.deepEqual((await status.json()).result.data.json, { available: false, reason: "paused", model: null });
  const auth = await fetch(`${base}/api/trpc/auth.me`);
  assert.equal(auth.status, 200);
  assert.equal((await auth.json()).result.data.json, null);
  const missing = await fetch(`${base}/api/missing`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error, "API route not found");
  console.log("PASS: native Node ESM Vercel entry imports compiled bundle; health, anonymous auth, disabled AI and JSON404 work without TypeScript loaders or provider secrets.");
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
